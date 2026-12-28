import { LineBotClient } from "@line/bot-sdk";
import { env } from "../config/env.js";

export const lineClient = LineBotClient.fromChannelAccessToken({
  channelAccessToken: env.lineChannelAccessToken,
});
