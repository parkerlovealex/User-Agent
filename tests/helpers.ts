import { randomUUID } from "node:crypto";
import { expect, type APIRequestContext } from "@playwright/test";
export const origin = "http://127.0.0.1:3000";
export const destination = "https://destination.example/finished?choice=ok";
export const fallback = "https://destination.example/declined";
export const same = { Origin: origin };
export async function newLink(api: APIRequestContext) {
  const name = "Test " + randomUUID().slice(0, 8);
  const res = await api.post("/api/admin/smartlinks", {
    headers: same,
    data: {
      name,
      destination_url: destination,
      fallback_url: fallback,
      status: "active",
    },
  });
  expect(res.status()).toBe(201);
  const { id, slug } = await res.json();
  return { id: id as string, slug: slug as string, name };
}
export async function opening(
  api: APIRequestContext,
  slug: string,
  headers: Record<string, string> = {},
) {
  const res = await api.get(`/s/${slug}`, { headers });
  expect(res.status()).toBe(200);
  const state = await api.storageState();
  expect(state.cookies.some((cookie) => cookie.name === "smartlink_visitor")).toBe(true);
  const match = (await res.text()).match(
    /opening\.[\da-f-]{36}\.[\da-f-]{36}\.\d+\.\d+\.\d+\.(?:-|[A-Za-z0-9_-]{1,2731})\.[\w-]{43}/,
  );
  expect(match).toBeTruthy();
  return match![0];
}
export async function accept(api: APIRequestContext, token: string) {
  const res = await api.post("/api/consent", {
    headers: same,
    data: { opening: token, decision: "accept" },
  });
  expect(res.status()).toBe(200);
  return (await res.json()).grant as string;
}
