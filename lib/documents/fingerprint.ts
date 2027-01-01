import { createHash } from "node:crypto";
import { contractParties, contractText, type Client, type ContractDoc } from "./model";

/**
 * The SHA-256 fingerprint of a contract's exact words and parties. It is kept with the signature,
 * so anyone can later check that the stored contract is the one that was signed.
 */
export function contractFingerprint(c: ContractDoc, client: Client, myName: string) {
  return createHash("sha256")
    .update(contractText(c, contractParties(c, client, myName)), "utf8")
    .digest("hex");
}
