export const LISTING_STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "draft", label: "Draft" },
  { value: "sold", label: "Sold" },
] as const;

export const CONDITION_OPTIONS = [
  { value: "new", label: "New" },
  { value: "used", label: "Used" },
] as const;

export const CURRENCY_OPTIONS = [
  { value: "AED", label: "AED - UAE Dirham" },
] as const;

export const DUBAI_AREAS = [
  "Dubai Marina",
  "Downtown Dubai",
  "Palm Jumeirah",
  "Jumeirah",
  "Deira",
  "Bur Dubai",
  "Al Barsha",
  "Arabian Ranches",
  "Dubai Silicon Oasis",
  "Dubai Internet City",
  "Dubai Media City",
  "Business Bay",
  "JLT (Jumeirah Lakes Towers)",
  "Al Furjan",
  "Dubai Hills Estate",
  "Mirdif",
  "Al Nahda",
  "International City",
  "Sports City",
  "Dubai Investment Park",
] as const;

export const CATEGORIES_WITH_SUBCATEGORIES = [
  {
    id: "electronics",
    name: "Electronics",
    subcategories: ["phones", "computers", "tv_audio", "gaming"],
  },
  {
    id: "vehicles",
    name: "Vehicles",
    subcategories: ["cars", "bikes", "boats"],
  },
  {
    id: "property",
    name: "Property",
    subcategories: ["apartment", "villa", "commercial"],
  },
  {
    id: "fashion",
    name: "Fashion",
    subcategories: ["clothing", "shoes", "accessories"],
  },
  {
    id: "home_garden",
    name: "Home & Garden",
    subcategories: ["furniture", "decor", "appliances"],
  },
  {
    id: "jobs",
    name: "Jobs",
    subcategories: ["it_jobs", "sales_jobs", "hospitality", "education"],
  },
  {
    id: "services",
    name: "Services",
    subcategories: ["repair", "cleaning", "moving", "tutoring"],
  },
  {
    id: "community",
    name: "Community",
    subcategories: ["events", "pets", "lost_found", "volunteering"],
  },
] as const;
