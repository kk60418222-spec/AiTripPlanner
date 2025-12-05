// Generate an image using Hugging Face Inference API (e.g., Stable Diffusion)
export const fetchImageFromHuggingFace = async (prompt: string): Promise<string | null> => {
  const HF_API_KEY = (import.meta as any).env?.VITE_HF_API_KEY;
  if (!HF_API_KEY) return null;
  const response = await fetch('https://api-inference.huggingface.co/models/stabilityai/stable-diffusion-2', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${HF_API_KEY}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify({ inputs: prompt })
  });
  if (!response.ok) return null;
  const contentType = response.headers.get('content-type');
  if (contentType && contentType.startsWith('image/')) {
    // If the response is an image, convert to a data URL
    const blob = await response.blob();
    return URL.createObjectURL(blob);
  } else if (contentType && contentType.includes('application/json')) {
    // If the response is JSON, check for errors
    const json = await response.json();
    if (json.error) {
      console.warn('Hugging Face API error:', json.error);
      return null;
    }
  }
  return null;
};
// Small helper service to fetch geocoding (Nominatim), a destination image (Wikipedia), and weather (Open-Meteo)
export const geocodePlace = async (place: string) => {
  const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(place)}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'ai-trip-planner/1.0 (contact@example.com)' } });
  if (!res.ok) throw new Error('Failed to geocode place');
  const data = await res.json();
  if (!data || data.length === 0) throw new Error('No geocoding results');
  return { lat: Number(data[0].lat), lon: Number(data[0].lon), display_name: data[0].display_name };
};

// Fetch a high-quality image for the place using Wikimedia / Wikipedia page images (no API key required)
export const fetchPlaceImage = async (place: string) => {
  // First, search for a matching Wikipedia page
  const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(place)}&format=json&origin=*`;
  const searchRes = await fetch(searchUrl);
  if (!searchRes.ok) return null;
  const searchJson = await searchRes.json();
  const first = searchJson?.query?.search?.[0];
  if (!first) return null;
  const title = first.title;

  // Now request the page image (thumbnail)
  const imageUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=pageimages&format=json&pithumbsize=1200&origin=*`;
  const imgRes = await fetch(imageUrl);
  if (!imgRes.ok) return null;
  const imgJson = await imgRes.json();
  const pages = imgJson?.query?.pages || {};
  const page = Object.values(pages)[0] as any;
  if (page && page.thumbnail && page.thumbnail.source) return page.thumbnail.source as string;
  return null;
};

// Fetch multiple images for a place by searching Wikipedia and collecting thumbnails
export const fetchPlaceImages = async (place: string, maxImages = 6): Promise<string[]> => {
  // Try multiple related search queries to increase chances of attractive images
  const queries = [place, `${place} tourism`, `${place} landmark`, `${place} city`, `${place} sightseeing`];
  const images: string[] = [];

  for (const q of queries) {
    if (images.length >= maxImages) break;
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&format=json&origin=*`;
    try {
      const searchRes = await fetch(searchUrl);
      if (!searchRes.ok) continue;
      const searchJson = await searchRes.json();
      const results = searchJson?.query?.search || [];
      for (let i = 0; i < Math.min(results.length, maxImages * 2); i++) {
        if (images.length >= maxImages) break;
        const title = results[i].title;
        const imageUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=pageimages&format=json&pithumbsize=1200&origin=*`;
        try {
          const imgRes = await fetch(imageUrl);
          if (!imgRes.ok) continue;
          const imgJson = await imgRes.json();
          const pages = imgJson?.query?.pages || {};
          const page = Object.values(pages)[0] as any;
          if (page && page.thumbnail && page.thumbnail.source) {
            const src = page.thumbnail.source as string;
            if (!images.includes(src)) images.push(src);
          }
        } catch (e) {
          // ignore individual failures
        }
      }
    } catch (e) {
      // ignore and continue with other queries
    }
  }

  // If still short, add seeded picsum placeholders so UI always shows attractive images
  let seedIndex = 1;
  while (images.length < maxImages) {
    images.push(`https://picsum.photos/seed/${encodeURIComponent(place)}-${seedIndex}/1200/800`);
    seedIndex++;
  }

  return images.slice(0, maxImages);
};

// Attempt to fetch images using Google Custom Search API (client-side).
// Expects client-exposed env vars: VITE_GOOGLE_CSE_KEY and VITE_GOOGLE_CSE_CX.
export const fetchImagesFromGoogle = async (query: string, maxImages = 6): Promise<string[]> => {
  const GOOGLE_CSE_KEY = (import.meta as any).env?.VITE_GOOGLE_CSE_KEY ?? undefined;
  const GOOGLE_CSE_CX = (import.meta as any).env?.VITE_GOOGLE_CSE_CX ?? undefined;
  if (!GOOGLE_CSE_KEY || !GOOGLE_CSE_CX) return [];

  const url = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(GOOGLE_CSE_KEY)}&cx=${encodeURIComponent(GOOGLE_CSE_CX)}&q=${encodeURIComponent(query)}&searchType=image&num=${Math.min(maxImages,10)}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const json = await res.json();
    const items = json?.items || [];
    const urls: string[] = items.map((it: any) => it.link).filter(Boolean).slice(0, maxImages);
    return urls;
  } catch (e) {
    console.warn('fetchImagesFromGoogle failed', e instanceof Error ? e.message : e);
    return [];
  }
};

export interface WeatherInfo {
  current: {
    temperature: number;
    windspeed: number;
    winddirection: number;
    weathercode: number;
    time: string;
  };
  daily?: any;
}

// Fetch weather from Open-Meteo (no API key)
export const fetchWeather = async (lat: number, lon: number): Promise<WeatherInfo> => {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&daily=weathercode,temperature_2m_max,temperature_2m_min&timezone=auto`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to fetch weather');
  const json = await res.json();
  return { current: json.current_weather, daily: json.daily };
};
