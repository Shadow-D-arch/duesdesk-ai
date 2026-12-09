import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const envPath = path.resolve(__dirname, '../../.env');

dotenv.config({ path: envPath });

const parsedPort = Number.parseInt(process.env.PORT ?? '5000', 10);

export const env = {
  port: Number.isNaN(parsedPort) ? 5000 : parsedPort,
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  nodeEnv: process.env.NODE_ENV || 'development',
  nvidiaApiKey: process.env.NVIDIA_API_KEY,
  nvidiaModel: process.env.NVIDIA_MODEL,
  nvidiaBaseUrl: process.env.NVIDIA_BASE_URL,
  olostepApiKey: process.env.OLOSTEP_API_KEY,
  privateExtractionPromptB64: process.env.PRIVATE_EXTRACTION_PROMPT_B64,
  disablePrivatePrompt: process.env.DISABLE_PRIVATE_PROMPT === '1',
};
