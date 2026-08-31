import { VertexAI } from "@google-cloud/vertexai";

const project = process.env.GCP_PROJECT_ID;
const location = process.env.GCP_LOCATION || "us-central1"; // Configure location via GCP_LOCATION env var
const privateKey = process.env.GCP_PRIVATE_KEY;
const clientEmail = process.env.GCP_CLIENT_EMAIL;

let vertex_ai: VertexAI | null = null;

export function getVertexAI(): VertexAI {
  if (!project) {
    throw new Error("Missing GCP_PROJECT_ID environment variable.");
  }

  if (!vertex_ai) {
    const authOptions = privateKey && clientEmail ? {
      credentials: {
        client_email: clientEmail,
        private_key: privateKey.replace(/\\n/g, '\n'),
      }
    } : undefined;

    vertex_ai = new VertexAI({
      project,
      location,
      googleAuthOptions: authOptions
    } as any);
  }
  return vertex_ai;
}

export async function getGenerativeModel(modelName: string) {
  const vertexAI = getVertexAI();
  const generativeModel = vertexAI.preview.getGenerativeModel({ model: modelName });
  return generativeModel;
}
