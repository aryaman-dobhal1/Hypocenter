"use client";

import { useSearchParams } from "next/navigation";
import { EventView } from "./event-view";

/** The event page is static: the USGS id comes from ?id= and everything else is fetched in the browser. */
export function EventFromQuery() {
  const id = useSearchParams().get("id");
  if (!id)
    return (
      <div className="panel pointer-events-auto fixed right-4 top-20 w-[24rem] p-6 text-sm text-silver">
        No event chosen. Open one from the live feed or the time machine.
      </div>
    );
  return <EventView key={id} id={id} />;
}
