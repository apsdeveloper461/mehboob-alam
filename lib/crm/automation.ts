import "server-only";
import { registerAgents } from "./agents";

/**
 * The entry point for automatic work. Later parts of the CRM register their
 * jobs and reply handling here, so every caller (the hourly pass, the Resend
 * webhook) runs with all of them loaded.
 */
registerAgents();

export { emailEvent, receiveEmail, runAutomation } from "./email";
