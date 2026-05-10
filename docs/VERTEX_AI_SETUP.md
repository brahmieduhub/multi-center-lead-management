# Vertex AI Setup

This document outlines the setup and usage of Vertex AI within the Lead Processing Agent application.

## 1. Installation

1. Install the Google Cloud Vertex AI client library:
   ```bash
   npm install @google-cloud/vertexai
   ```
   Or, if using `yarn`:
   ```bash
   yarn add @google-cloud/vertexai
   ```

## 2. Configuration

1. **Google Cloud Project ID:** Ensure that the `GCP_PROJECT_ID` environment variable is set in your `.env.local` file or deployment environment. This is crucial for authenticating with Vertex AI.

   ```
   GCP_PROJECT_ID=your-gcp-project-id
   ```

2. **Authentication:** Vertex AI client library typically uses Application Default Credentials (ADC). Make sure your environment is authenticated with Google Cloud. This can be done by:
   - Logging in via `gcloud CLI`: `gcloud auth application-default login`
   - Providing a service account key file (less recommended for production on managed services like Vercel):
     Set the `GOOGLE_APPLICATION_CREDENTIALS` environment variable to the path of your service account key file.

3. **Location:** The Vertex AI models are initialized with a specific `location` (e.g., `us-central1`). This can be configured in `lib/vertex-ai.ts`.

## 3. Usage in `next-best-action` API

The `app/api/next-best-action/route.ts` endpoint has been updated to use Vertex AI for generating next best action recommendations. 

- The `getGenerativeModel` function from `lib/vertex-ai.ts` is used to initialize the `gemini-pro` model.
- The API constructs a prompt based on lead and school interaction details.
- The model's response is then parsed and normalized before being returned.

## 4. Testing

Dedicated unit tests for the Vertex AI integration can be found in `__tests__/next-best-action.test.ts`. These tests mock the Vertex AI model to ensure that the API endpoint correctly handles various scenarios, including valid responses and errors.

To run these tests:

```bash
npm run test:next-best-action
```

## 5. Cleaning Up (for development/testing)

If you need to revert the changes or remove the Vertex AI setup:

1. Uninstall the package:
   ```bash
   npm uninstall @google-cloud/vertexai
   ```
2. Remove `lib/vertex-ai.ts` and `__tests__/next-best-action.test.ts`.
3. Revert changes in `app/api/next-best-action/route.ts` and `package.json`.