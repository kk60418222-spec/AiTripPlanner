import { GoogleGenAI, Type } from "@google/genai";
import { TripDetails, ItineraryPlan, PackingList } from '../types';

// Create a new instance of the GoogleGenAI client.
// Note: We create it lazily to ensure the API key is available.
let ai: GoogleGenAI | null = null;
const getAiClient = () => {
  // Vite exposes env variables via import.meta.env, and client-side keys must be prefixed with VITE_
  const apiKey = (import.meta as any).env?.VITE_GEMINI_API_KEY ?? (import.meta as any).env?.GEMINI_API_KEY;
  if (!ai) {
    if (!apiKey) {
      throw new Error("API key is not configured. Please set VITE_GEMINI_API_KEY in your .env file.");
    }
    ai = new GoogleGenAI({ apiKey });
  }
  return ai;
}

// Retry helper with exponential backoff for transient errors (503, 429, network timeouts)
// Improvements:
// - Increased default retries
// - Added max backoff cap so waits don't grow unbounded
// - Throws a clearer error after exhausting retries
const retryWithBackoff = async <T>(fn: () => Promise<T>, retries = 6, initialDelayMs = 1000, maxBackoffMs = 30000): Promise<T> => {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      attempt++;
      const msg = err instanceof Error ? err.message : String(err);

      // Do not retry for authentication errors
      if (msg.includes('401') || msg.includes('403') || msg.toLowerCase().includes('permission denied') || msg.toLowerCase().includes('invalid api key')) {
        throw err;
      }

      // Only retry on transient server/network errors
      const isTransient = msg.includes('503') || msg.includes('429') || msg.includes('UNAVAILABLE') || msg.toLowerCase().includes('overloaded') || msg.toLowerCase().includes('timeout') || msg.toLowerCase().includes('network');
      if (!isTransient) {
        throw err;
      }

      // If we've exhausted retries, throw a clearer, final error
      if (attempt > retries) {
        const finalMsg = `The AI service is currently overloaded or unavailable (attempted ${attempt} times). Please wait a few minutes and try again.`;
        console.error(`Retries exhausted: ${finalMsg} Last error: ${msg.substring(0,200)}`);
        throw new Error(finalMsg);
      }

      // Calculate backoff with jitter and cap it
      const rawBackoff = initialDelayMs * Math.pow(2, attempt - 1);
      const jitter = Math.floor(Math.random() * 500);
      const backoff = Math.min(maxBackoffMs, rawBackoff + jitter);
      console.warn(`Transient error encountered (attempt ${attempt}/${retries}). Retrying after ${backoff}ms. Error: ${msg.substring(0,120)}`);
      await new Promise(res => setTimeout(res, backoff));
    }
  }
};


/**
 * Defines the JSON schema for the ItineraryPlan object.
 * This schema is provided to the Gemini model to ensure it returns a well-structured
 * JSON response, improving reliability and eliminating the need for fragile text parsing.
 */
const itinerarySchema = {
  type: Type.OBJECT,
  properties: {
    trip_summary: {
      type: Type.OBJECT,
      properties: {
        destination: { type: Type.STRING },
        duration_days: { type: Type.INTEGER },
        traveler_type: { type: Type.STRING },
      },
      required: ['destination', 'duration_days', 'traveler_type'],
    },
    daily_itinerary: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          day: { type: Type.INTEGER },
          title: { type: Type.STRING },
          activities: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                description: { type: Type.STRING },
                travel_time_from_previous: { type: Type.STRING },
              },
              required: ['description'],
            },
          },
          food_suggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
          daily_weather_forecast: { type: Type.STRING },
          transport_advisory: { type: Type.STRING },
        },
        required: ['day', 'title', 'activities', 'food_suggestions'],
      },
    },
    hotel_suggestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          type: { type: Type.STRING },
          estimated_cost_per_night_inr: { type: Type.NUMBER },
          official_link: { type: Type.STRING },
          booking_link: { type: Type.STRING },
        },
        required: ['name', 'type', 'estimated_cost_per_night_inr'],
      },
    },
    transport_suggestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          mode: { type: Type.STRING },
          details: { type: Type.STRING },
          official_link: { type: Type.STRING },
        },
        required: ['mode', 'details'],
      },
    },
    activity_recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
    weather_info: { type: Type.STRING },
    cost_estimation: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          estimated_cost_inr: { type: Type.NUMBER },
        },
        required: ['category', 'estimated_cost_inr'],
      },
    },
    overall_estimated_cost_inr: { type: Type.NUMBER },
  },
  required: [
    'trip_summary', 'daily_itinerary', 'hotel_suggestions',
    'transport_suggestions', 'activity_recommendations', 'weather_info',
    'cost_estimation', 'overall_estimated_cost_inr'
  ],
};


/**
 * Generates a detailed trip itinerary by calling the Gemini API.
 * It constructs a prompt from the user's trip details and requests a structured
 * JSON response by providing a schema. This makes the function robust and reliable.
 * @param details - An object containing the user's trip requirements (destination, duration, etc.).
 * @returns A promise that resolves to a complete ItineraryPlan object.
 * @throws An error if the API call fails or the response cannot be parsed.
 */
export const generateTripPlan = async (details: TripDetails): Promise<ItineraryPlan> => {
  // Construct a prompt for the Gemini model, instructing it to return a JSON object based on the provided schema.
  const prompt = `
    Create a detailed trip itinerary based on the following details. Your response MUST be a valid JSON object adhering to the provided schema.

    - Destination (From): ${details.from}
    - Destination (To): ${details.to}
    - Duration: ${details.days} days
    - Budget: INR ${details.budget.toLocaleString('en-IN')}
    - Number of Members Traveling: ${details.memberCount}

    Provide a complete and comprehensive plan including a trip summary, a detailed daily itinerary with activities and food suggestions, 3 hotel suggestions, transport options, general tips, a weather summary, and a detailed cost estimation. Make sure all optional fields in the schema like 'travel_time_from_previous' or 'official_link' are included where relevant.
  `;

  try {
    const aiClient = getAiClient();
    // Call the Gemini API to generate content, specifying a JSON response format and the schema.
    const response = await retryWithBackoff(() => aiClient.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: itinerarySchema,
        temperature: 0.5, // A lower temperature for more predictable and factual responses.
      },
    }));

    // Parse the model's text response, which should be a JSON string.
    if (!response.text) {
      throw new Error("No response text received from Gemini API.");
    }
    const parsedPlan = JSON.parse(response.text.trim());
    // Combine the parsed plan with a new unique ID. Grounding sources are not available in this mode.
    return { ...parsedPlan, id: Date.now().toString() };

  } catch (error) {
    console.error("Error generating trip plan from Gemini API:", error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    
    // Handle service unavailable / overloaded errors
    if (errorMessage.includes('503') || errorMessage.includes('UNAVAILABLE') || errorMessage.includes('overloaded')) {
        throw new Error("The AI service is currently overloaded. Please wait a moment and try again.");
    }
    
    // Handle specific API key errors
    if (errorMessage.includes('API_KEY') || errorMessage.includes('API key') || errorMessage.includes('permission denied') || errorMessage.includes('401') || errorMessage.includes('403')) {
        throw new Error("Invalid API key. Please check your VITE_GEMINI_API_KEY in .env.local");
    }
    
    // Handle rate limiting and quota errors
    if (errorMessage.includes('429') || errorMessage.includes('RESOURCE_EXHAUSTED') || errorMessage.includes('quota')) {
        throw new Error("API quota exceeded. Please try again in a few minutes.");
    }
    
    // Handle network errors
    if (errorMessage.includes('ECONNREFUSED') || errorMessage.includes('ETIMEDOUT') || errorMessage.includes('network')) {
        throw new Error("Network error. Please check your internet connection and try again.");
    }
    
    // Handle JSON parsing errors
    if (error instanceof SyntaxError) {
        throw new Error("The AI returned an invalid response format. Please try again.");
    }
    
    // Generic fallback error
    throw new Error("Failed to communicate with the AI model. Please try again later.");
  }
};

// Generate destination images using the AI client if available.
// This function attempts to use any image-generation surface exposed by the GenAI client.
// If the client doesn't provide an image API or the call fails, it returns an empty array so callers can fallback.
export const generateDestinationImages = async (destination: string, maxImages = 6): Promise<string[]> => {
  const prompt = `Create ${maxImages} photorealistic, high-resolution images of ${destination}. Focus on iconic landmarks, scenic viewpoints, and attractive tourist spots. Provide variety in composition (wide landscape, close-up detail, people enjoying the scene) and prefer golden-hour lighting. Output images suitable for web display.`;
  try {
    const aiClient = getAiClient();
    const anyClient: any = aiClient as any;

    // Choose the best available image generation method supported by the client.
    const callImageApi = async () => {
      // newer clients sometimes expose `images.generate`
      if (anyClient.images && typeof anyClient.images.generate === 'function') {
        return anyClient.images.generate({ prompt, n: maxImages, size: '2048x1365' });
      }
      // some clients offer models.generateImage or models.generate with image config
      if (anyClient.models && typeof anyClient.models.generateImage === 'function') {
        return anyClient.models.generateImage({ model: 'image-generate', prompt, count: maxImages, size: '2048x1365' });
      }
      // fallback: models.generate with type image (best-effort)
      if (anyClient.models && typeof anyClient.models.generate === 'function') {
        return anyClient.models.generate({ model: 'image-bison', prompt, imageCount: maxImages });
      }
      throw new Error('Image generation API not available on this client');
    };

    const resp: any = await retryWithBackoff(() => callImageApi());

    const urls: string[] = [];
    // Try common response shapes
    if (resp?.artifacts && Array.isArray(resp.artifacts)) {
      for (const a of resp.artifacts) {
        if (a.uri) urls.push(a.uri);
        else if (a.base64) urls.push(`data:image/png;base64,${a.base64}`);
        else if (a.url) urls.push(a.url);
      }
    }
    if (resp?.data && Array.isArray(resp.data)) {
      for (const d of resp.data) {
        if (d.url) urls.push(d.url);
        else if (d.image && d.image.base64) urls.push(`data:image/png;base64,${d.image.base64}`);
        else if (d.b64_json) urls.push(`data:image/png;base64,${d.b64_json}`);
      }
    }
    if (resp?.outputs && Array.isArray(resp.outputs)) {
      for (const o of resp.outputs) {
        if (o.url) urls.push(o.url);
        else if (o.content && o.content[0] && o.content[0].image) {
          const b64 = o.content[0].image.base64;
          if (b64) urls.push(`data:image/png;base64,${b64}`);
        }
      }
    }

    // Deduplicate and limit
    return Array.from(new Set(urls)).slice(0, maxImages);
  } catch (e) {
    console.warn('AI image generation failed:', e instanceof Error ? e.message : e);
    return [];
  }
};

// Fast short summary plus attractions (used to give a quicker UI response)
// NOTE: quick-summary / attractions helper previously lived here. Removed at user request.

/**
 * Generates a personalized packing list based on a given trip plan.
 * It calls the Gemini API with a specific JSON schema to ensure the output
 * is a well-structured JSON object.
 * @param plan - The ItineraryPlan object for which to generate a packing list.
 * @returns A promise that resolves to a PackingList object.
 * @throws An error if the API call fails or returns an invalid format.
 */
export const generatePackingList = async (plan: ItineraryPlan): Promise<PackingList> => {
  // Define the expected JSON schema for the packing list. This ensures the model's output is structured.
  const packingSchema = {
    type: Type.OBJECT,
    properties: {
      categories: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            category: { type: Type.STRING },
            items: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['category', 'items'],
        },
      },
    },
    required: ['categories'],
  };

  // Construct a prompt that includes all relevant details from the trip plan.
  const prompt = `
    Based on the following trip itinerary, create a personalized packing list.
    - Destination: ${plan.trip_summary.destination}
    - Duration: ${plan.trip_summary.duration_days} days
    - Weather: ${plan.weather_info}
    - Traveler Type: ${plan.trip_summary.traveler_type}
    - Planned Activities: ${plan.daily_itinerary.flatMap(d => d.activities.map(a => a.description)).join(', ')}

    Group the items into logical categories like 'Clothing', 'Toiletries', 'Electronics', 'Documents', and 'Miscellaneous'. 
    The list should be practical and tailored to the specific details of the trip.
    Your response MUST be a valid JSON object adhering to the provided schema.
  `;

  try {
    const aiClient = getAiClient();
    // Call the Gemini API, requesting a JSON response that adheres to the defined schema.
    const response = await retryWithBackoff(() => aiClient.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: packingSchema,
      },
    }));
    // Parse the JSON string from the response text.
    if (!response.text) {
      throw new Error("No response text received from Gemini API.");
    }
    return JSON.parse(response.text.trim());
  } catch (error) {
    console.error("Error generating packing list:", error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    
    // Handle service unavailable / overloaded errors
    if (errorMessage.includes('503') || errorMessage.includes('UNAVAILABLE') || errorMessage.includes('overloaded')) {
        throw new Error("The AI service is currently overloaded. Please wait a moment and try again.");
    }
    
    // Handle specific API key errors
    if (errorMessage.includes('API_KEY') || errorMessage.includes('API key') || errorMessage.includes('permission denied') || errorMessage.includes('401') || errorMessage.includes('403')) {
        throw new Error("Invalid API key. Please check your VITE_GEMINI_API_KEY in .env.local");
    }
    
    // Handle rate limiting and quota errors
    if (errorMessage.includes('429') || errorMessage.includes('RESOURCE_EXHAUSTED') || errorMessage.includes('quota')) {
        throw new Error("API quota exceeded. Please try again in a few minutes.");
    }
    
    // Handle network errors
    if (errorMessage.includes('ECONNREFUSED') || errorMessage.includes('ETIMEDOUT') || errorMessage.includes('network')) {
        throw new Error("Network error. Please check your internet connection and try again.");
    }
    
    throw new Error("Failed to generate a packing list. Please try again later.");
  }
};