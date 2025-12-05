export interface TripDetails {
  from: string;
  to: string;
  days: number;
  budget: number;
  memberCount: number;
}

export interface Activity {
  description: string;
  travel_time_from_previous?: string;
}

export interface DailyPlan {
  day: number;
  title: string;
  activities: Activity[];
  food_suggestions: string[];
  daily_weather_forecast?: string;
  transport_advisory?: string;
}

export interface HotelSuggestion {
  name: string;
  type: string;
  estimated_cost_per_night_inr: number;
  official_link?: string;
  booking_link?: string;
}

export interface TransportSuggestion {
  mode: string;
  details: string;
  official_link?: string;
}

export interface CostEstimation {
  category: string;
  estimated_cost_inr: number;
}

export interface GroundingChunk {
  type: 'web' | 'maps';
  uri: string;
  title: string;
}

export interface ItineraryPlan {
  id: string; // Unique identifier for the trip plan
  trip_summary: {
    destination: string;
    duration_days: number;
    traveler_type: string;
  };
  daily_itinerary: DailyPlan[];
  hotel_suggestions: HotelSuggestion[];
  transport_suggestions: TransportSuggestion[];
  activity_recommendations: string[];
  weather_info: string;
  cost_estimation: CostEstimation[];
  overall_estimated_cost_inr: number;
  grounding_sources?: GroundingChunk[];
}

export interface SavedTrip {
  id: string;
  userInput: TripDetails;
  generatedPlan: ItineraryPlan;
}

export interface User {
  email: string;
  // In a real app, this would be a hashed password
  password: string;
}

export interface PackingCategory {
  category: string;
  items: string[];
}

export interface PackingList {
  categories: PackingCategory[];
}