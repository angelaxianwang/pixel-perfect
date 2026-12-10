import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { getTrip } from "./trips.functions";
import type { TripState } from "./trip-types";

export const tripQuery = (code: string) =>
  queryOptions({
    queryKey: ["trip", code],
    queryFn: () => getTrip({ data: { code } }),
    refetchInterval: 15_000,
  });

/** For child routes of /t/$code: the layout already guarantees the trip loaded and the visitor joined. */
export function useTripState(code: string): TripState & { me: NonNullable<TripState["me"]> } {
  const { data } = useSuspenseQuery(tripQuery(code));
  if (!data.ok || !data.data.me) throw new Error("Trip unavailable");
  return data.data as TripState & { me: NonNullable<TripState["me"]> };
}
