import { describe, expect, test } from "bun:test";

import { answerPlanTrip } from "@/features/plan-trip/server";

const ROTA_URL = "https://rota.example.com";

describe("answerPlanTrip", () => {
  const request = (country: string) =>
    new URL(`https://traviz.example.com/plan-trip?country=${country}`);

  test("redirects to a new trip in Rota", () => {
    const response = answerPlanTrip(request("FRA"), ROTA_URL);

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://rota.example.com/viagens/nova?pais=FR");
  });

  test("answers not found without a Rota URL or a known country", () => {
    expect(answerPlanTrip(request("FRA"), undefined).status).toBe(404);
    expect(answerPlanTrip(request("XXX"), ROTA_URL).status).toBe(404);
    expect(answerPlanTrip(request("fr%22"), ROTA_URL).status).toBe(404);
  });
});
