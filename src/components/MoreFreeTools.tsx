const TOOLS = [
  {
    href: "https://www.sjtravel.in/trip-quote",
    name: "SJ Tours and Travels",
    blurb: "See a day-by-day plan and an estimated cost for your trip.",
  },
  {
    href: "https://aikitstart.com/tool-finder",
    name: "AIKitStart",
    blurb: "Answer four short questions to find a free AI tool that suits your work.",
  },
  {
    href: "https://darshanslot.pages.dev/ttd-alerts/",
    name: "DarshanSlot",
    blurb: "Get reminders before Tirumala TTD darshan quota releases.",
  },
  {
    href: "https://raahvue.pages.dev/share",
    name: "RaahVue",
    blurb: "Make a shareable card for your road trip with the route, distance and journey times.",
  },
  {
    href: "https://bharatbuild-site.pages.dev/near-me",
    name: "Bharat Build",
    blurb: "Find expressways, metro lines, airports and other infrastructure projects near you or near a PIN code.",
  },
  {
    href: "https://shieldindia.pages.dev/scam-checker/",
    name: "ShieldIndia",
    blurb: "Check a suspicious message, link or UPI ID for warning signs, right on your phone.",
  },
  {
    href: "https://preppal-ugcnet.pages.dev/exam-mode/",
    name: "PrepPal UGC NET",
    blurb: "Practise for UGC NET with a free timed mock test.",
  },
] as const;

export function MoreFreeTools() {
  return (
    <details className="more-free-tools">
      <summary>More free tools from us</summary>
      <nav aria-label="More free tools from us">
        <ul>
          {TOOLS.map((tool) => (
            <li key={tool.href}>
              <a href={tool.href}>{tool.name}</a> — {tool.blurb}
            </li>
          ))}
        </ul>
      </nav>
    </details>
  );
}
