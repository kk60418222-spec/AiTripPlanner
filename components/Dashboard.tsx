import React, { useState, useEffect, useMemo } from 'react';
import { TripDetails, ItineraryPlan, SavedTrip, DailyPlan, Activity, HotelSuggestion, TransportSuggestion, CostEstimation, PackingList } from '../types';
import { generateTripPlan, generatePackingList, generateDestinationImages } from '../services/geminiService';
import LoadingSpinner from './LoadingSpinner';
import {
  PlaneIcon, LogoutIcon, BookmarkIcon, TrashIcon, EyeIcon, BookOpenIcon,
  MapPinIcon, CalendarIcon, WalletIcon, UserGroupIcon, RupeesIcon, SunIcon,
  LightbulbIcon, FoodIcon, ClockIcon,
  PencilIcon, BedIcon, TicketIcon, AlertTriangleIcon, LinkIcon, MoonIcon, SuitcaseIcon
} from './icons';
import { Theme } from '../App';
// ...existing code...

interface DashboardProps {
  onLogout: () => void;
  currentUser: string;
  theme: Theme;
  toggleTheme: () => void;
}

const Dashboard: React.FC<DashboardProps> = ({ onLogout, currentUser, theme, toggleTheme }) => {
  const [tripDetails, setTripDetails] = useState<TripDetails>({ from: '', to: '', days: 5, budget: 50000, memberCount: 1 });
  const [generatedPlan, setGeneratedPlan] = useState<ItineraryPlan | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedTrips, setSavedTrips] = useState<SavedTrip[]>([]);
  const [activeView, setActiveView] = useState<'form' | 'plan' | 'saved'>('form');
  const [editingTripId, setEditingTripId] = useState<string | null>(null);
  const [packingList, setPackingList] = useState<PackingList | null>(null);
  const [isPackingListLoading, setIsPackingListLoading] = useState(false);

  const isGuest = currentUser === 'Guest';
  const SAVED_TRIPS_DB_KEY = useMemo(() => `ai_trip_planner_saved_${currentUser}`, [currentUser]);

  useEffect(() => {
    if (isGuest) return;
    const storedTrips = localStorage.getItem(SAVED_TRIPS_DB_KEY);
    if (storedTrips) setSavedTrips(JSON.parse(storedTrips));
  }, [SAVED_TRIPS_DB_KEY, isGuest]);
  
  const resetForm = () => {
    setTripDetails({ from: '', to: '', days: 5, budget: 50000, memberCount: 1 });
    setEditingTripId(null);
  };
  
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setTripDetails(prev => ({ ...prev, [name]: name === 'days' || name === 'budget' ? Number(value) : value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tripDetails.from || !tripDetails.to) {
      setError("Please fill in the 'From' and 'To' destinations.");
      return;
    }
    setIsLoading(true);
    setError(null);
    setGeneratedPlan(null);
    setPackingList(null);

    try {
      // Generate the full plan (wait for AI) and show it when ready.
      const plan = await generateTripPlan(tripDetails);
      if (editingTripId && !isGuest) {
        // Update existing saved trip
        const updatedTrip: SavedTrip = { id: editingTripId, userInput: tripDetails, generatedPlan: plan };
        const updatedTrips = savedTrips.map(t => t.id === editingTripId ? updatedTrip : t);
        setSavedTrips(updatedTrips);
        localStorage.setItem(SAVED_TRIPS_DB_KEY, JSON.stringify(updatedTrips));
        setEditingTripId(null);
      }
      setGeneratedPlan(plan);
      setActiveView('plan');
    } catch (err) {
      setError(err instanceof Error ? err.message : "An unknown error occurred.");
      setActiveView('form');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveTrip = async () => {
    if (!generatedPlan || isGuest) return;
    if (savedTrips.some(trip => trip.id === generatedPlan.id)) {
      alert("This trip is already saved.");
      return;
    }
    const newSavedTrip: SavedTrip = { id: generatedPlan.id, userInput: tripDetails, generatedPlan };
    const updatedTrips = [...savedTrips, newSavedTrip];
    setSavedTrips(updatedTrips);
    localStorage.setItem(SAVED_TRIPS_DB_KEY, JSON.stringify(updatedTrips));
    
    // Save to MongoDB via API
    try {
      const response = await fetch('/api/save-trip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: currentUser,
          tripId: generatedPlan.id,
          userInput: tripDetails,
          generatedPlan
        })
      });
      if (!response.ok) {
        console.warn('Failed to save trip to database, but saved locally');
      } else {
        console.log('Trip saved to database successfully');
      }
    } catch (err) {
      console.warn('Error saving trip to database:', err);
    }
    
    alert("Trip saved successfully!");
  };

  const handleDeleteTrip = (tripId: string) => {
    if (isGuest) return;
    if (window.confirm("Are you sure you want to delete this trip?")) {
      const updatedTrips = savedTrips.filter(trip => trip.id !== tripId);
      setSavedTrips(updatedTrips);
      localStorage.setItem(SAVED_TRIPS_DB_KEY, JSON.stringify(updatedTrips));
    }
  };

  const handleViewTrip = (trip: SavedTrip) => {
    setTripDetails(trip.userInput);
    setGeneratedPlan(trip.generatedPlan);
    setPackingList(null);
    setEditingTripId(null);
    setActiveView('plan');
  };
  
  const handleEditTrip = (trip: SavedTrip) => {
    setTripDetails(trip.userInput);
    setEditingTripId(trip.id);
    setActiveView('form');
  };

  const handleNewPlan = () => {
    setGeneratedPlan(null);
    setPackingList(null);
    resetForm();
    setError(null);
    setActiveView('form');
  };
  
  const handleGeneratePackingList = async () => {
    if(!generatedPlan) return;
    setIsPackingListLoading(true);
    setPackingList(null);
    try {
      const list = await generatePackingList(generatedPlan);
      setPackingList(list);
    } catch(err) {
      alert(err instanceof Error ? err.message : "Failed to generate packing list.");
    } finally {
      setIsPackingListLoading(false);
    }
  };

  const renderContent = () => {
    // Show plan view only when the full plan is available
    if (activeView === 'plan' && generatedPlan) {
        return (
        <ItineraryPlanView 
          plan={generatedPlan}
          origin={tripDetails?.from ?? ''}
            onSave={handleSaveTrip} 
            onNewPlan={handleNewPlan}
            packingList={packingList}
            isPackingListLoading={isPackingListLoading}
            onGeneratePackingList={handleGeneratePackingList}
            isGuest={isGuest}
          />
        );
    }
    if (activeView === 'saved' && !isGuest) {
      return <SavedTripsView trips={savedTrips} onView={handleViewTrip} onDelete={handleDeleteTrip} onEdit={handleEditTrip} />;
    }
    return (
      <TripForm 
        details={tripDetails} 
        onChange={handleInputChange} 
        onSubmit={handleSubmit}
        isLoading={isLoading}
        error={error}
        isEditing={!!editingTripId}
        onCancelEdit={() => { setEditingTripId(null); resetForm(); }}
      />
    );
  };
  
  return (
    <div className="flex flex-col min-h-screen bg-gray-100 dark:bg-gray-950">
      <header className="bg-white dark:bg-gray-900 shadow-md sticky top-0 z-20">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <PlaneIcon className="w-8 h-8 text-blue-600 dark:text-blue-400" />
              <h1 className="text-xl font-bold text-gray-800 dark:text-white">AI Trip Planner</h1>
            </div>
            <nav className="flex items-center gap-4">
              <button onClick={handleNewPlan} className="font-medium text-gray-600 hover:text-blue-600 dark:text-gray-300 dark:hover:text-blue-400 transition-colors flex items-center gap-2">
                <PencilIcon className="w-5 h-5" /> New Plan
              </button>
              {!isGuest && (
                <button onClick={() => setActiveView('saved')} className="font-medium text-gray-600 hover:text-blue-600 dark:text-gray-300 dark:hover:text-blue-400 transition-colors flex items-center gap-2">
                  <BookmarkIcon className="w-5 h-5" /> Saved Trips ({savedTrips.length})
                </button>
              )}
              <div className="flex items-center gap-4 text-sm text-gray-500 dark:text-gray-400">
                <span>|</span>
                <button onClick={toggleTheme} title="Toggle theme">
                  {theme === 'light' ? <MoonIcon className="w-5 h-5" /> : <SunIcon className="w-5 h-5" />}
                </button>
                <span>{currentUser}</span>
                <button onClick={onLogout} title="Logout">
                  <LogoutIcon className="w-5 h-5 text-red-500 hover:text-red-700 dark:hover:text-red-400" />
                </button>
              </div>
            </nav>
          </div>
        </div>
      </header>
      <main className="flex-1 container mx-auto p-4 sm:p-6 lg:p-8">{renderContent()}</main>
    </div>
  );
};

const TripForm: React.FC<{
    details: TripDetails; onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
    onSubmit: (e: React.FormEvent) => void; isLoading: boolean; error: string | null; isEditing: boolean; onCancelEdit: () => void;
}> = ({ details, onChange, onSubmit, isLoading, error, isEditing, onCancelEdit }) => (
    <div className="max-w-2xl mx-auto animate-fade-in">
        <div className="text-center mb-8">
            <h2 className="text-3xl font-extrabold text-gray-900 dark:text-white">{isEditing ? 'Update Your Trip' : 'Plan Your Next Adventure'}</h2>
            <p className="mt-2 text-lg text-gray-600 dark:text-gray-400">{isEditing ? 'Modify the details and regenerate your itinerary.' : "Tell us about your dream trip, and we'll craft the perfect itinerary."}</p>
        </div>
        <form onSubmit={onSubmit} className="p-8 space-y-6 bg-white dark:bg-gray-800 rounded-xl shadow-lg">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <InputField icon={<MapPinIcon className="w-5 h-5 text-gray-400"/>} label="From" name="from" value={details.from} onChange={onChange} placeholder="e.g., Mumbai" required />
                <InputField icon={<MapPinIcon className="w-5 h-5 text-gray-400"/>} label="To" name="to" value={details.to} onChange={onChange} placeholder="e.g., Goa" required />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <InputField icon={<CalendarIcon className="w-5 h-5 text-gray-400"/>} label="Duration (days)" name="days" type="number" value={details.days.toString()} onChange={onChange} min={1} max={30} />
                <InputField icon={<WalletIcon className="w-5 h-5 text-gray-400"/>} label="Budget (INR)" name="budget" type="number" value={details.budget.toString()} onChange={onChange} step={1000} />
            </div>
            <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">How many members are travelling?</label>
                <div className="relative">
                  <UserGroupIcon className="w-5 h-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input id="memberCount" name="memberCount" type="number" value={details.memberCount.toString()} onChange={onChange} min={1} max={50} className="w-full pl-10 pr-4 py-2 text-gray-900 dark:text-white bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:outline-none transition" aria-label="Number of members" required />
                </div>
            </div>
            {error && <p className="text-sm text-red-500 text-center">{error}</p>}
            <div className="flex flex-col sm:flex-row gap-4">
                {isEditing && <button type="button" onClick={onCancelEdit} className="w-full flex justify-center py-3 px-4 border border-gray-300 dark:border-gray-600 rounded-lg shadow-sm text-sm font-medium text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-700 hover:bg-gray-50 dark:hover:bg-gray-600 transition">Cancel Edit</button>}
                <button type="submit" disabled={isLoading} className="w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-100 dark:focus:ring-offset-gray-950 focus:ring-blue-500 transition duration-300 disabled:bg-blue-400 disabled:cursor-not-allowed">
                    {isLoading ? <><LoadingSpinner /> Generating...</> : (isEditing ? 'Update Plan' : 'Generate Trip Plan')}
                </button>
            </div>
        </form>
    </div>
);

const InputField: React.FC<{
    icon: React.ReactNode; label: string; name: string; value: string; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void; [key: string]: any;
}> = ({ icon, label, name, value, onChange, ...props }) => (
    <div>
        <label htmlFor={name} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{label}</label>
        <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">{icon}</div>
            <input id={name} name={name} value={value} onChange={onChange} {...props} className="w-full pl-10 pr-4 py-2 text-gray-900 dark:text-white bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:outline-none transition" />
        </div>
    </div>
);

import { geocodePlace, fetchPlaceImages, fetchWeather, fetchImagesFromGoogle, fetchImageFromHuggingFace, WeatherInfo } from '../services/locationService';

const ItineraryPlanView: React.FC<{
  plan: ItineraryPlan; origin?: string; onSave: () => void; onNewPlan: () => void; packingList: PackingList | null; isPackingListLoading: boolean; onGeneratePackingList: () => void; isGuest: boolean;
}> = ({ plan, origin = '', onSave, onNewPlan, packingList, isPackingListLoading, onGeneratePackingList, isGuest }) => {
  // Read the Google Maps Embed API key from the client environment (VITE_ prefix required)
  // We also accept a legacy VITE_GOOGLE_MAPS_KEY var name if present.
  const GOOGLE_MAPS_KEY = (import.meta as any).env?.VITE_GOOGLE_MAPS_API_KEY ?? (import.meta as any).env?.VITE_GOOGLE_MAPS_KEY ?? undefined;
  // Google Custom Search API key (client-side) — used to fetch images when configured
  const GOOGLE_CSE_KEY = (import.meta as any).env?.VITE_GOOGLE_CSE_KEY ?? undefined;

  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [metaLoading, setMetaLoading] = useState(false);
  type PhotoItem = { src: string; provider: 'hf' | 'gemini' | 'google' | 'wiki' | 'placeholder' | 'unknown' };
  const [photoGallery, setPhotoGallery] = useState<PhotoItem[]>([]);
  // visited places are used during generation; per-slot regeneration removed so we don't persist them

  // Strong prompt templates (component scope so regen handlers can use them)
  const placePromptTemplate = (place: string) => (
    `A beautiful, realistic, high-resolution travel photograph of ${place} in ${plan.trip_summary.destination}, ` +
    `showing the location or activity as a tourist would see it (landmark, market, street, viewpoint, cultural scene), ` +
    `cinematic composition, bright natural daylight, crisp details, vivid colors, professional travel photography, no text or watermark, ultra-detailed`
  );

  const destinationPromptTemplate = (seed?: number) => (
    `A beautiful, realistic, high-resolution travel photo of ${plan.trip_summary.destination} as a tourist destination: ` +
    `wide cityscape / famous landmark / iconic scenery, vibrant colors, sunny or golden-hour lighting, ultra-detailed, realistic textures, ` +
    `high resolution, professional travel photography, no text or watermark --seed ${seed ?? ''}`
  );

  // helper: try multiple HF prompt variations
  const tryHFVariations = async (base: string, maxAttempts = 3): Promise<string | null> => {
    const variants = [
      base,
      base + ', street-level perspective, candid tourist scene',
      base + ', aerial view or wide-angle cityscape, cinematic lighting',
      base + ', golden hour lighting, dramatic clouds, photorealistic'
    ];
    for (let i = 0; i < Math.min(maxAttempts, variants.length); i++) {
      try {
        const img = await fetchImageFromHuggingFace(variants[i]);
        if (img) return img;
      } catch (e) {
        // ignore and continue
      }
    }
    return null;
  };
  // regeneration UI removed — generation is automatic and varied
  const [geoCoords, setGeoCoords] = useState<{ lat: number; lon: number } | null>(null);

  useEffect(() => {
    let mounted = true;
    setMetaLoading(true);
    (async () => {
      try {
        // geocode destination to get lat/lon
        const geo = await geocodePlace(plan.trip_summary.destination);
        if (geo && geo.lat && geo.lon) setGeoCoords({ lat: geo.lat, lon: geo.lon });

        // Start fetching images and weather in parallel for speed
        const imagesPromise = (async () => {
          const items: PhotoItem[] = [];
          // track sources so we avoid duplicates in the gallery
          const seen = new Set<string>();

          // Build a list of up to 6 unique visited place/activity phrases.
          const visited: string[] = [];
          for (const day of plan.daily_itinerary) {
            for (const act of day.activities) {
              const text = (act.description || '').trim();
              if (text && !visited.includes(text)) visited.push(text);
              if (visited.length >= 6) break;
            }
            if (visited.length >= 6) break;
          }

          // visited places captured in 'visited' variable; per-slot regeneration removed

          // 1) Try to generate images specifically for the places/activities visited (prefer HF with variations)
          for (const place of visited) {
            if (items.length >= 6) break;
              try {
              let prompt = placePromptTemplate(place);
              let hfImg: string | null = null;
              // try variations and ensure uniqueness
              for (let attempt = 0; attempt < 5 && !hfImg; attempt++) {
                const img = await tryHFVariations(prompt, 3);
                if (!img) continue;
                if (!seen.has(img)) hfImg = img;
                else {
                  // tweak prompt slightly for uniqueness
                  if (attempt === 0) prompt += ', different perspective';
                  else if (attempt === 1) prompt += ', close-up, detailed texture';
                  else prompt += `, variation ${attempt}`;
                }
              }
              if (hfImg) { items.push({ src: hfImg, provider: 'hf' }); seen.add(hfImg); continue; }
            } catch (e) { /* ignore and continue */ }
          }

          // 2) If gallery still short, generate destination-wide images with slight prompt variations
          let seed = 1;
          while (items.length < 6) {
            let prompt = destinationPromptTemplate(seed);
            try {
              let hfImg: string | null = null;
              // try a few times with slightly different prompts to get varied images
              for (let attempt = 0; attempt < 6 && !hfImg; attempt++) {
                const img = await tryHFVariations(prompt, 3);
                if (!img) break;
                if (!seen.has(img)) hfImg = img;
                else prompt = `${destinationPromptTemplate(seed)} --variation ${attempt}`;
              }
              if (hfImg) { items.push({ src: hfImg, provider: 'hf' }); seen.add(hfImg); }
              else { break; }
            } catch (e) { break; }
            seed++;
          }
          // Fallbacks if Hugging Face fails
          if (items.length < 6) {
            try {
              const generated = await generateDestinationImages(plan.trip_summary.destination, 6 - items.length).catch(() => []);
              for (const url of generated) {
                if (items.length >= 6) break;
                if (!seen.has(url)) { items.push({ src: url, provider: 'gemini' }); seen.add(url); }
              }
            } catch {}
          }
          if (GOOGLE_CSE_KEY && items.length < 6) {
            const googleImgs = await fetchImagesFromGoogle(`${plan.trip_summary.destination} landmarks`, 6 - items.length).catch(() => []);
            for (const url of googleImgs) {
              if (items.length >= 6) break;
              if (!seen.has(url)) { items.push({ src: url, provider: 'google' }); seen.add(url); }
            }
          }
          if (items.length < 6) {
            const wiki = await fetchPlaceImages(plan.trip_summary.destination, 6 - items.length).catch(() => []);
            for (const url of wiki) {
              if (items.length >= 6) break;
              if (!seen.has(url)) { items.push({ src: url, provider: 'wiki' }); seen.add(url); }
            }
          }
          if (items.length < 6) {
            let seed = 1;
            while (items.length < 6) {
              const p = `https://picsum.photos/seed/${encodeURIComponent(plan.trip_summary.destination)}-ai-${seed}/800/600`;
              if (!seen.has(p)) { items.push({ src: p, provider: 'placeholder' }); seen.add(p); }
              seed++;
            }
          }
          return items.slice(0, 6);
        })();

        const weatherPromise = fetchWeather(geo.lat, geo.lon).catch(() => null);

        // Wait for both to finish
        const [gallery, w] = await Promise.all([imagesPromise, weatherPromise]);
        if (mounted) {
          setPhotoGallery(gallery);
          setWeather(w);
        }
      } catch (err) {
        if (mounted) {
          setPhotoGallery([]);
          setWeather(null);
        }
        console.warn('Failed to load destination media or weather', err);
      } finally {
        if (mounted) setMetaLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [plan]);

  const Card: React.FC<{title: string; icon: React.ReactNode; children: React.ReactNode; className?: string}> = ({ title, icon, children, className = '' }) => (
      <div className={`bg-white dark:bg-gray-900 rounded-xl shadow-lg overflow-hidden ${className}`}>
          <div className="p-5">
              <div className="flex items-center gap-3 mb-4">
                  <span className="text-blue-500">{icon}</span>
                  <h3 className="text-xl font-bold text-gray-900 dark:text-white">{title}</h3>
              </div>
              <div className="space-y-4">{children}</div>
          </div>
      </div>
  );

  return (
      <div className="space-y-8 animate-fade-in">
          <header className="text-center p-6 rounded-xl shadow-lg bg-white dark:bg-gray-900">
                <h2 className="text-4xl font-extrabold tracking-tight">Your Trip {origin ? `from ${origin} to ${plan.trip_summary.destination}` : `to ${plan.trip_summary.destination}`}</h2>
                <p className="mt-2 text-lg">{plan.trip_summary.duration_days} days of adventure</p>
                {/* quick summary removed */}
                <div className="mt-6 flex justify-center flex-wrap gap-4">
                  <button 
                    onClick={onSave} 
                    disabled={isGuest}
                    title={isGuest ? "Sign up to save trips" : "Save Trip"}
                    className="px-6 py-2 bg-green-600 text-white font-semibold rounded-lg shadow-md hover:bg-green-700 transition flex items-center gap-2 disabled:bg-green-400 disabled:cursor-not-allowed"
                  >
                    <BookmarkIcon className="w-5 h-5"/> Save Trip
                  </button>
                  <button onClick={onGeneratePackingList} disabled={isPackingListLoading} className="px-6 py-2 bg-purple-600 text-white font-semibold rounded-lg shadow-md hover:bg-purple-700 transition flex items-center gap-2 disabled:bg-purple-400">
                    {isPackingListLoading ? <LoadingSpinner /> : <SuitcaseIcon className="w-5 h-5"/>} Generate Packing List
                  </button>
                  <button onClick={onNewPlan} className="px-6 py-2 bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-200 font-semibold rounded-lg shadow-md hover:bg-gray-300 dark:hover:bg-gray-600 transition flex items-center gap-2"><PencilIcon className="w-5 h-5"/> New Plan</button>
              </div>
                    {metaLoading && <div className="mt-3 text-sm">Loading destination preview and weather...</div>}
                  </header>

          {/* Photo gallery: 5-6 destination photos in separate shapes */}
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm text-gray-600 dark:text-gray-400">Gallery — destination & activity images</div>
            <div />
          </div>
          <section className="grid grid-cols-2 sm:grid-cols-3 gap-4 my-4">
            {/* Always show 6 slots in a 3x2 grid; use seeded placeholders when needed */}
            {Array.from({ length: 6 }).map((_, idx) => {
              const item = photoGallery[idx] ?? { src: `https://picsum.photos/seed/${encodeURIComponent(plan.trip_summary.destination)}-${idx}/800/600`, provider: 'placeholder' as const };
              return (
                <div key={idx} className="w-full h-44 overflow-hidden rounded-xl shadow-md bg-gray-100 relative group">
                  <img src={item.src} alt={`${plan.trip_summary.destination} ${idx+1}`} className="w-full h-full object-cover object-center transform group-hover:scale-105 transition duration-500" />
                  {/* regenerate image control for this gallery slot */}
                  {/* per-slot regenerate removed — images are generated automatically */}
                  {/* Provider badge */}
                  {item.provider !== 'placeholder' && (
                    <div className="absolute left-2 bottom-2 z-20 px-2 py-1 rounded-md bg-black/60 text-xs text-white flex items-center gap-2">
                      <span className="uppercase font-semibold">{item.provider === 'hf' ? 'HF' : (item.provider === 'gemini' ? 'Gemini' : (item.provider === 'google' ? 'Google' : (item.provider === 'wiki' ? 'Wiki' : 'Unknown')))}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </section>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 space-y-8">
                    {packingList && (
                      <Card title="Personalized Packing List" icon={<SuitcaseIcon className="w-6 h-6"/>}>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
                            {packingList.categories.map(category => (
                              <div key={category.category}>
                                <h4 className="font-bold text-gray-800 dark:text-gray-200 mb-2">{category.category}</h4>
                                <ul className="list-disc list-inside space-y-1 text-gray-600 dark:text-gray-400">
                                  {category.items.map(item => <li key={item}>{item}</li>)}
                                </ul>
                              </div>
                            ))}
                          </div>
                      </Card>
                    )}
                    <Card title="Daily Itinerary" icon={<BookOpenIcon className="w-6 h-6"/>}>
                        {plan.daily_itinerary.map((day: DailyPlan) => {
                            const mapQuery = day.activities.map(activity => `${activity.description}, ${plan.trip_summary.destination}`).join('|');
                            const mapSrc = `https://www.google.com/maps/embed/v1/search?key=${GOOGLE_MAPS_KEY}&q=${encodeURIComponent(mapQuery)}`;
                            const hasGoogleKey = !!GOOGLE_MAPS_KEY;
                            const hasGeo = !!(geoCoords && geoCoords.lat && geoCoords.lon);
                            let osmSrc: string | null = null;
                            if (hasGeo) {
                              const lat = geoCoords!.lat;
                              const lon = geoCoords!.lon;
                              const bboxSize = 0.06; // small bounding box for the map area
                              const left = lon - bboxSize;
                              const right = lon + bboxSize;
                              const top = lat + bboxSize;
                              const bottom = lat - bboxSize;
                              osmSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${left}%2C${bottom}%2C${right}%2C${top}&layer=mapnik&marker=${lat}%2C${lon}`;
                            }
                            return (
                                <div key={day.day} className="border-t border-gray-200 dark:border-gray-700 pt-4 first:border-t-0 first:pt-0">
                                    <h4 className="text-lg font-bold text-blue-600 dark:text-blue-400 mb-3">Day {day.day}: {day.title}</h4>
                                    {(day.daily_weather_forecast || day.transport_advisory) && (
                                        <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-lg space-y-2 text-sm">
                                            {day.daily_weather_forecast && <div className="flex items-center gap-2 text-gray-700 dark:text-blue-200"><SunIcon className="w-5 h-5 text-yellow-500"/><span>{day.daily_weather_forecast}</span></div>}
                                            {day.transport_advisory && <div className="flex items-center gap-2 text-gray-700 dark:text-blue-200"><AlertTriangleIcon className="w-5 h-5 text-orange-500"/><span>{day.transport_advisory}</span></div>}
                                        </div>
                                    )}
                                    <div className="relative pl-6">
                                        {day.activities.map((activity: Activity, index: number) => (
                                            <div key={index} className="relative pb-8">
                                                <div className="absolute top-1 -left-[34px] h-full w-px bg-gray-300 dark:bg-gray-600"></div>
                                                <div className="absolute top-1 -left-10 w-4 h-4 rounded-full bg-blue-500 border-4 border-white dark:border-gray-900"></div>
                                                <p className="text-gray-800 dark:text-gray-200">{activity.description}</p>
                                                {activity.travel_time_from_previous && (
                                                    <div className="absolute top-full -mt-5 left-0 flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                                                        <ClockIcon className="w-3 h-3"/>
                                                        <span>{activity.travel_time_from_previous}</span>
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                    <div className="mt-4 rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700">
                    {hasGoogleKey ? (
                      <iframe src={mapSrc} width="100%" height="350" className="no-border-iframe" allowFullScreen loading="lazy" referrerPolicy="no-referrer-when-downgrade" title={`Map of activities for Day ${day.day}`}></iframe>
                    ) : hasGeo && osmSrc ? (
                      <iframe src={osmSrc} width="100%" height="350" className="no-border-iframe" loading="lazy" title={`Map of ${plan.trip_summary.destination}`}></iframe>
                    ) : (
                                          <div className="h-80 flex items-center justify-center bg-gray-200 dark:bg-gray-800">
                                            <div className="text-center text-gray-600 dark:text-gray-400 p-4">
                                              <AlertTriangleIcon className="w-10 h-10 mx-auto mb-2 text-red-500" />
                                              <p className="font-semibold">Map Display Unavailable</p>
                                              <p className="text-sm">An API key is required to display the map. Please configure it in your environment.</p>
                                            </div>
                                          </div>
                                      )}
                                    </div>
                                    <div className="mt-6">
                                        <h5 className="font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-2 pt-2"><FoodIcon className="w-5 h-5"/> Food Suggestions</h5>
                                        <ul className="list-disc list-inside space-y-2 pl-2 mt-2 text-gray-600 dark:text-gray-400">
                                            {day.food_suggestions.map((food, index) => <li key={index}>{food}</li>)}
                                        </ul>
                                    </div>
                                </div>
                            )
                        })}
                    </Card>
                </div>

                <div className="space-y-8">
                    {weather && (
                      <Card title="Current Weather" icon={<SunIcon className="w-6 h-6"/>}>
                        <div className="text-center">
                          <div className="text-4xl font-bold">{Math.round(weather.current.temperature)}°C</div>
                          <div className="text-sm opacity-80">As of {new Date(weather.current.time).toLocaleString()}</div>
                          <div className="mt-3 flex justify-center gap-4 text-sm">
                            <div>Wind: <span className="font-medium">{weather.current.windspeed} km/h</span></div>
                            <div>Direction: <span className="font-medium">{weather.current.winddirection}°</span></div>
                          </div>
                        </div>
                      </Card>
                    )}
                    <Card title="Cost Estimation" icon={<RupeesIcon className="w-6 h-6"/>}>
                        <ul className="space-y-2 text-gray-700 dark:text-gray-300">
                           {plan.cost_estimation.map((cost: CostEstimation, index: number) => <li key={index} className="flex justify-between"><span>{cost.category}</span><span className="font-medium">₹{cost.estimated_cost_inr.toLocaleString('en-IN')}</span></li>)}
                        </ul>
                        <div className="border-t border-gray-200 dark:border-gray-700 pt-2 mt-2 font-bold text-lg flex justify-between text-gray-900 dark:text-white"><span>Total</span><span>₹{plan.overall_estimated_cost_inr.toLocaleString('en-IN')}</span></div>
                    </Card>
                    <Card title="Hotel Suggestions" icon={<BedIcon className="w-6 h-6"/>}>
                        {plan.hotel_suggestions.map((hotel: HotelSuggestion, index: number) => (
                            <div key={index} className="border-t border-gray-200 dark:border-gray-700 pt-3 pb-1 first:border-t-0 first:pt-0">
                                <p className="font-semibold text-gray-800 dark:text-gray-200">{hotel.name} <span className="text-sm font-normal text-gray-500 bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded-full">{hotel.type}</span></p>
                                <p className="text-sm text-gray-600 dark:text-gray-400">Est. ₹{hotel.estimated_cost_per_night_inr.toLocaleString('en-IN')} / night</p>
                                <div className="flex items-center gap-4 mt-2">
                                    {hotel.official_link && <a href={hotel.official_link} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline"><LinkIcon className="w-3 h-3" /> Official Site</a>}
                                    {hotel.booking_link && <a href={hotel.booking_link} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline"><LinkIcon className="w-3 h-3" /> Book Now</a>}
                                </div>
                            </div>
                        ))}
                    </Card>
                    <Card title="Transport Suggestions" icon={<TicketIcon className="w-6 h-6"/>}>
                        {plan.transport_suggestions.map((transport: TransportSuggestion, index: number) => (
                            <div key={index} className="border-t border-gray-200 dark:border-gray-700 pt-3 pb-1 first:border-t-0 first:pt-0">
                                <p className="font-semibold text-gray-800 dark:text-gray-200">{transport.mode}</p>
                                <p className="text-sm text-gray-600 dark:text-gray-400">{transport.details}</p>
                                {transport.official_link && <a href={transport.official_link} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline mt-2"><LinkIcon className="w-3 h-3" /> View Details / Book</a>}
                            </div>
                        ))}
                    </Card>
                    <Card title="General Tips" icon={<LightbulbIcon className="w-6 h-6"/>}>
                        <ul className="list-disc list-inside space-y-2 pl-2 text-gray-600 dark:text-gray-400">{plan.activity_recommendations.map((tip, index) => <li key={index}>{tip}</li>)}</ul>
                    </Card>
                </div>
            </div>
        </div>
    );
}

const SavedTripsView: React.FC<{
    trips: SavedTrip[]; onView: (trip: SavedTrip) => void; onDelete: (tripId: string) => void; onEdit: (trip: SavedTrip) => void;
}> = ({ trips, onView, onDelete, onEdit }) => (
    <div className="max-w-4xl mx-auto animate-fade-in">
        <h2 className="text-3xl font-extrabold text-gray-900 dark:text-white mb-6">Your Saved Trips</h2>
        {trips.length > 0 ? (
            <div className="space-y-4">
                {trips.map(trip => (
                    <div key={trip.id} className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between transition hover:shadow-lg hover:border-blue-500 border border-transparent">
                        <div className="mb-3 sm:mb-0">
                            <p className="font-bold text-lg text-gray-800 dark:text-gray-200">{trip.userInput.from} to {trip.userInput.to}</p>
                            <p className="text-sm text-gray-500 dark:text-gray-400">{trip.userInput.days} days, {trip.userInput.memberCount} member{trip.userInput.memberCount > 1 ? 's' : ''}</p>
                        </div>
                        <div className="flex items-center gap-3">
                            <button onClick={() => onView(trip)} className="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 p-2 rounded-full hover:bg-blue-100 dark:hover:bg-blue-900/50 transition" title="View Trip"><EyeIcon className="w-6 h-6"/></button>
                            <button onClick={() => onEdit(trip)} className="text-green-600 hover:text-green-800 dark:text-green-400 dark:hover:text-green-300 p-2 rounded-full hover:bg-green-100 dark:hover:bg-green-900/50 transition" title="Edit Trip"><PencilIcon className="w-6 h-6"/></button>
                            <button onClick={() => onDelete(trip.id)} className="text-red-500 hover:text-red-700 dark:hover:text-red-400 p-2 rounded-full hover:bg-red-100 dark:hover:bg-red-900/50 transition" title="Delete Trip"><TrashIcon className="w-6 h-6"/></button>
                        </div>
                    </div>
                ))}
            </div>
        ) : (
            <div className="text-center py-12 px-6 bg-white dark:bg-gray-800 rounded-lg shadow-md">
                <BookmarkIcon className="w-12 h-12 mx-auto text-gray-400" />
                <h3 className="mt-2 text-lg font-medium text-gray-900 dark:text-white">No saved trips yet</h3>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Create a new plan and save it to see it here!</p>
            </div>
        )}
    </div>
);

export default Dashboard;