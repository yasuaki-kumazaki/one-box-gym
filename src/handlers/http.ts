// Lambda entry (API Gateway / Function URL): LINE webhook + LIFF API.
import { handle } from "@hono/aws-lambda";
import { app } from "../app.js";

export const handler = handle(app);
