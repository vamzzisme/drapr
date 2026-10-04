/** WMO weather codes, grouped into words a stylist can dress for. */
function describe(code: number): string {
  if (code === 0) return "clear skies";
  if (code <= 3) return "partly cloudy";
  if (code <= 48) return "foggy";
  if (code <= 67 || (code >= 80 && code <= 82)) return "rainy";
  if (code <= 77 || code === 85 || code === 86) return "snowy";
  return "thunderstorms";
}

/**
 * Today's forecast for the browser's location, as one line for the stylist.
 * Open-Meteo is free and keyless; the location never touches our servers.
 */
export async function todaysWeather(): Promise<string> {
  if (!navigator.geolocation) throw new Error("This browser can't share your location");
  const position = await new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      maximumAge: 30 * 60_000,
      timeout: 10_000,
    }),
  ).catch(() => {
    throw new Error("Allow location access to dress for today's weather");
  });

  const { latitude, longitude } = position.coords;
  const response = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude.toFixed(2)}&longitude=${longitude.toFixed(2)}` +
      "&current=temperature_2m,weather_code,wind_speed_10m" +
      "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max" +
      "&timezone=auto&forecast_days=1",
  );
  if (!response.ok) throw new Error("Couldn't fetch today's weather");
  const data = (await response.json()) as {
    current: { temperature_2m: number; weather_code: number; wind_speed_10m: number };
    daily: {
      temperature_2m_max: number[];
      temperature_2m_min: number[];
      precipitation_probability_max: number[];
    };
  };

  const round = Math.round;
  const wind = data.current.wind_speed_10m >= 25 ? ", windy" : "";
  return `${round(data.current.temperature_2m)}°C now (${round(data.daily.temperature_2m_min[0]!)}–${round(data.daily.temperature_2m_max[0]!)}°C today), ${describe(data.current.weather_code)}${wind}, ${data.daily.precipitation_probability_max[0] ?? 0}% chance of rain`;
}
