import type { TableCanvasData } from "./types.ts";

const COUNTRIES = ["United States", "Canada", "United Kingdom", "Germany", "France", "Netherlands", "Spain", "Sweden"];

export const fixtures: Record<"default", TableCanvasData> = {
  default: {
    canvasTitle: "Import contacts",
    title: "Review imported contacts",
    intro: "From trade-show-leads.csv. Fix what's flagged or ask me to. Nothing is saved until you import.",
    noun: ["contact", "contacts"],
    submitLabel: "Import {n} contacts",
    columns: [
      { id: "name", label: "Name", required: true, icon: "user" },
      { id: "email", label: "Email", type: "email", required: true, unique: true },
      { id: "phone", label: "Phone", type: "tel" },
      { id: "country", label: "Country", type: "select", options: COUNTRIES, icon: "globe" },
    ],
    rows: [
      { id: "c1", name: "Dana Ortiz", email: "dana@northwind.example", phone: "+1 415 555 0142", country: "United States" },
      { id: "c2", name: "Lukas Becker", email: "lukas@kestrel.example", phone: "+49 30 5550 1123", country: "Deutschland" },
      { id: "c3", name: "Amara Okafor", email: "amara@brightline.example", phone: "+44 20 7946 0321", country: "UK" },
      { id: "c4", name: "Hiro Tanaka", email: "hiro@pinecrest.example", phone: "+1 206 555 0177", country: "United States" },
      { id: "c5", name: "", email: "julien@atelier.example", phone: "+33 1 5550 2290", country: "France" },
      { id: "c6", name: "Sofia Lindqvist", email: "sofia@nordvik", phone: "+46 8 5550 3341", country: "Sweden" },
      { id: "c7", name: "Marcus Reed", email: "marcus@harborpoint.example", phone: "+1 312 555 0190", country: "USA" },
      { id: "c8", name: "Priya Raman", email: "priya@meridian.example", phone: "+44 161 555 0101", country: "United Kingdom" },
      { id: "c9", name: "Tom Alvarez", email: "tom@summit.example", phone: "555-01", country: "United States" },
      { id: "c10", name: "Elena Petrova", email: "elena@lumen.example", phone: "+31 20 555 0145", country: "Netherlands" },
      { id: "c11", name: "Noah Fischer", email: "noah@kestrel.example", phone: "+49 89 5550 7781", country: "Germany" },
      { id: "c12", name: "Grace Kim", email: "grace@oakridge.example", phone: "+1 646 555 0133", country: "United States" },
      { id: "c13", name: "Dana Ortiz", email: "dana@northwind.example", phone: "", country: "United States" },
      { id: "c14", name: "Isabel Costa", email: "isabel@verde.example", phone: "+34 91 555 0188", country: "Spain" },
      { id: "c15", name: "Oliver Grant", email: "oliver@fernhill.example", phone: "+1 604 555 0119", country: "Canada" },
      { id: "c16", name: "Mei Chen", email: "mei@quanta.example", phone: "+1 408 555 0164", country: "United States" },
      { id: "c17", name: "Jonas Berg", email: "jonas@fjord.example", phone: "+46 31 555 0172", country: "Sweden" },
      { id: "c18", name: "Chloe Martin", email: "", phone: "+33 4 5550 1180", country: "France" },
      { id: "c19", name: "Ravi Shah", email: "ravi@cobalt.example", phone: "+44 20 7946 0874", country: "United Kingdom" },
      { id: "c20", name: "Ana Silva", email: "ana@solaris.example", phone: "+34 93 555 0127", country: "Spain" },
      { id: "c21", name: "Ethan Brooks", email: "ethan@ironwood.example", phone: "+1 617 555 0158", country: "United States" },
      { id: "c22", name: "Lea Vogel", email: "lea@alpen.example", phone: "+49 40 5550 6620", country: "Germany" },
      { id: "c23", name: "Sam Wright", email: "sam@bluepeak.example", phone: "+1 720 555 0186", country: "United States" },
      { id: "c24", name: "Nina Novak", email: "nina@riverstone.example", phone: "+31 10 555 0193", country: "Netherlands" },
    ],
  },
};
