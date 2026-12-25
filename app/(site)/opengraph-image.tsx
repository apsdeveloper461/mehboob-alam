import { getContent } from "@/lib/content";
import { OG_SIZE, siteCard } from "@/lib/og";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "A web product pulled apart into four layers: interface, API, data and services";
export const revalidate = 3600;

export default async function Image() {
  const { profile } = await getContent();
  return siteCard(profile.name, profile.headline, profile.role);
}
