import { getMessages } from "next-intl/server";

// The only messages sent to the browser: what client components that cannot take props need (the error
// boundaries). Everything else is rendered on the server.
export async function clientMessages() {
  const messages = await getMessages();
  return { Error: messages.Error };
}
