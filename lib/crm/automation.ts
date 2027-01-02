import "server-only";
import { registerAfterSale } from "./after-sale";
import { registerAgents } from "./agents";
import { registerContracts } from "./contracts";

/**
 * The entry point for automatic work. Later parts of the CRM register their
 * jobs and reply handling here, so every caller (the hourly pass, the Resend
 * webhook) runs with all of them loaded.
 */
registerAgents();
registerAfterSale();
registerContracts();

export { emailEvent, receiveEmail, runAutomation } from "./email";
