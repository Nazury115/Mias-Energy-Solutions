"use client";

import Image from "next/image";
import { useState } from "react";

type Customer = { readonly name: string; readonly logo: string | null };

// Spec: customers and partners strip refresh (LOGO-1 to LOGO-6). Logos keep their own colours.
export function CustomerStrip({ customers }: { customers: readonly Customer[] }) {
  const [paused, setPaused] = useState(false);
  return <div className="site-container customer-band" data-paused={paused || undefined}>
    <div className="customer-intro">
      <h2 id="customers-heading">Customers and partners</h2>
      <button type="button" className="customer-motion" aria-pressed={paused} onClick={() => setPaused(value => !value)}>
        <span aria-hidden="true">{paused ? "▶" : "❚❚"}</span>{paused ? "Play logos" : "Pause logos"}
      </button>
    </div>
    <div className="customer-window">
      <div className="customer-track">
        {[false, true].map(copy => (
          <ul key={String(copy)} aria-hidden={copy || undefined}>
            {customers.map(customer => (
              <li key={customer.name} className={customer.logo ? undefined : "customer-name"}>
                {customer.logo && <Image src={customer.logo} alt="" width={180} height={78} />}
                <span className={customer.logo ? "visually-hidden" : undefined}>{customer.name}</span>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  </div>;
}
