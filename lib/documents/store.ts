import "server-only";
import { getFlag, getLook, setFlag } from "@/lib/crm/email";
import { readTemplates, type Template, type TemplateKey } from "./kinds";
import { readDetails, readDocLook, type DocDetails, type DocLook } from "./look";

/** Document settings live in the CRM settings table, next to the email look. */

export async function getDocLook(): Promise<DocLook> {
  const [saved, emailLook] = await Promise.all([getFlag("document_look"), getLook()]);
  return readDocLook(saved, emailLook);
}

export const saveDocLook = (look: DocLook) => setFlag("document_look", look);

export const getDetails = async (): Promise<DocDetails> => readDetails(await getFlag("document_details"));
export const saveDetails = (details: DocDetails) => setFlag("document_details", details);

export const getDocTemplates = async () => readTemplates(await getFlag("document_templates"));

export async function saveDocTemplate(key: TemplateKey, template: Template) {
  const saved = ((await getFlag("document_templates")) ?? {}) as Record<string, Template>;
  await setFlag("document_templates", { ...saved, [key]: template });
}

/** Back to the starting text: the saved copy is removed. */
export async function resetDocTemplate(key: TemplateKey) {
  const saved = { ...(((await getFlag("document_templates")) ?? {}) as Record<string, Template>) };
  delete saved[key];
  await setFlag("document_templates", saved);
}

/** Everything a document needs to be drawn: the look and who it's from. */
export async function docBrand() {
  const [look, details] = await Promise.all([getDocLook(), getDetails()]);
  return { look, details };
}
