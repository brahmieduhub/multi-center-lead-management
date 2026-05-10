import { VertexAI } from "@google-cloud/vertexai";

const project = process.env.GCP_PROJECT_ID;
const location = "us-central1"; // You can change this to your preferred location

let vertex_ai: VertexAI | null = null;

export function getVertexAI(): VertexAI {
  if (!project) {
    throw new Error("Missing GCP_PROJECT_ID environment variable.");
  }

  if (!vertex_ai) {
    vertex_ai = new VertexAI({ project, location });
  }
  return vertex_ai;
}

export async function getGenerativeModel(modelName: string) {
  const vertexAI = getVertexAI();
  const generativeModel = vertexAI.preview.getGenerativeModel({ model: modelName });
  return generativeModel;
}
