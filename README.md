<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>


## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. (Optional) Set the `VITE_HF_API_KEY` in [.env.local](.env.local) to your Hugging Face API key for gallery image generation (get one at https://huggingface.co/settings/tokens)
4. Run the app:
   `npm run dev`

Image generation prompts
------------------------

The app uses the Hugging Face Inference API (when `VITE_HF_API_KEY` is present) to generate gallery images that are strongly related to the destination and visited places. Below are the exact prompt templates used so you can tweak them.

- Place/activity prompt (used when the itinerary lists specific places/activities):

```text
"A beautiful, realistic, high-resolution travel photograph of {PLACE} in {DESTINATION}, showing the location or activity as a tourist would see it (landmark, market, street, viewpoint, cultural scene), cinematic composition, bright natural daylight, crisp details, vivid colors, professional travel photography, no text or watermark, ultra-detailed"
```

- Destination-wide prompt (used to fill remaining slots):

```text
"A beautiful, realistic, high-resolution travel photo of {DESTINATION} as a tourist destination: wide cityscape / famous landmark / iconic scenery, vibrant colors, sunny or golden-hour lighting, ultra-detailed, realistic textures, high resolution, professional travel photography, no text or watermark"
```

You can modify these templates in `components/Dashboard.tsx` under the gallery generation logic to change style, lighting, or composition preferences.

Regenerating and provider info
--------------------------------

The gallery now generates all images automatically when a trip plan is created — there is no manual "Regenerate" button.
Generation behavior: the app attempts to create varied and accurate images for each slot using a place-first approach (Hugging Face variations → Gemini → Wikipedia → placeholder). Each gallery image shows a small provider badge (HF, Gemini, Google, Wiki) when a non-placeholder provider produced it.

If you want to force a different provider order or change the visual style, edit the gallery logic in `components/Dashboard.tsx`.


