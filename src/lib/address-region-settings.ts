export type AddressRegion = { code: string; name: string };
export type AddressCountry = { code: string; isActive: boolean; name: string; regions: AddressRegion[] };

const regions = (values: string[][]): AddressRegion[] => values.map(([code, name]) => ({ code, name }));

export const DEFAULT_ADDRESS_COUNTRIES: AddressCountry[] = [
  {
    code: "USA", isActive: true, name: "United States", regions: regions([
      ["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"], ["CA", "California"], ["CO", "Colorado"], ["CT", "Connecticut"], ["DE", "Delaware"], ["FL", "Florida"], ["GA", "Georgia"], ["HI", "Hawaii"], ["ID", "Idaho"], ["IL", "Illinois"], ["IN", "Indiana"], ["IA", "Iowa"], ["KS", "Kansas"], ["KY", "Kentucky"], ["LA", "Louisiana"], ["ME", "Maine"], ["MD", "Maryland"], ["MA", "Massachusetts"], ["MI", "Michigan"], ["MN", "Minnesota"], ["MS", "Mississippi"], ["MO", "Missouri"], ["MT", "Montana"], ["NE", "Nebraska"], ["NV", "Nevada"], ["NH", "New Hampshire"], ["NJ", "New Jersey"], ["NM", "New Mexico"], ["NY", "New York"], ["NC", "North Carolina"], ["ND", "North Dakota"], ["OH", "Ohio"], ["OK", "Oklahoma"], ["OR", "Oregon"], ["PA", "Pennsylvania"], ["RI", "Rhode Island"], ["SC", "South Carolina"], ["SD", "South Dakota"], ["TN", "Tennessee"], ["TX", "Texas"], ["UT", "Utah"], ["VT", "Vermont"], ["VA", "Virginia"], ["WA", "Washington"], ["WV", "West Virginia"], ["WI", "Wisconsin"], ["WY", "Wyoming"], ["DC", "District of Columbia"],
    ]),
  },
  {
    code: "CAN", isActive: true, name: "Canada", regions: regions([
      ["AB", "Alberta"], ["BC", "British Columbia"], ["MB", "Manitoba"], ["NB", "New Brunswick"], ["NL", "Newfoundland and Labrador"], ["NS", "Nova Scotia"], ["NT", "Northwest Territories"], ["NU", "Nunavut"], ["ON", "Ontario"], ["PE", "Prince Edward Island"], ["QC", "Quebec"], ["SK", "Saskatchewan"], ["YT", "Yukon"],
    ]),
  },
  {
    code: "MEX", isActive: true, name: "Mexico", regions: regions([
      ["AGU", "Aguascalientes"], ["BCN", "Baja California"], ["BCS", "Baja California Sur"], ["CAM", "Campeche"], ["CHP", "Chiapas"], ["CHH", "Chihuahua"], ["CMX", "Ciudad de Mexico"], ["COA", "Coahuila"], ["COL", "Colima"], ["DUR", "Durango"], ["GUA", "Guanajuato"], ["GRO", "Guerrero"], ["HID", "Hidalgo"], ["JAL", "Jalisco"], ["MEX", "Mexico"], ["MIC", "Michoacan"], ["MOR", "Morelos"], ["NAY", "Nayarit"], ["NLE", "Nuevo Leon"], ["OAX", "Oaxaca"], ["PUE", "Puebla"], ["QUE", "Queretaro"], ["ROO", "Quintana Roo"], ["SLP", "San Luis Potosi"], ["SIN", "Sinaloa"], ["SON", "Sonora"], ["TAB", "Tabasco"], ["TAM", "Tamaulipas"], ["TLA", "Tlaxcala"], ["VER", "Veracruz"], ["YUC", "Yucatan"], ["ZAC", "Zacatecas"],
    ]),
  },
];

export function configuredAddressCountries(value: unknown): AddressCountry[] {
  if (!Array.isArray(value)) return DEFAULT_ADDRESS_COUNTRIES;
  const countries = value.flatMap((candidate) => {
    if (!candidate || typeof candidate !== "object") return [];
    const item = candidate as Record<string, unknown>;
    const code = String(item.code ?? "").trim().toUpperCase();
    const name = String(item.name ?? "").trim();
    if (!/^[A-Z]{2,3}$/.test(code) || !name) return [];
    const candidateRegions = Array.isArray(item.regions) ? item.regions : [];
    const normalizedRegions = candidateRegions.flatMap((region) => {
      if (!region || typeof region !== "object") return [];
      const record = region as Record<string, unknown>;
      const regionCode = String(record.code ?? "").trim().toUpperCase();
      const regionName = String(record.name ?? "").trim();
      return regionCode && regionName ? [{ code: regionCode, name: regionName }] : [];
    });
    return [{ code, isActive: item.isActive !== false, name, regions: normalizedRegions }];
  });
  return countries.length ? countries : DEFAULT_ADDRESS_COUNTRIES;
}

export function normalizeAddressCountryCode(code: string, countryName: string, countries: AddressCountry[]) {
  const normalized = code.trim().toUpperCase();
  const aliases: Record<string, string> = { CA: "CAN", MX: "MEX", US: "USA" };
  const aliased = aliases[normalized] ?? normalized;
  return countries.find((country) => country.code === aliased)?.code
    ?? countries.find((country) => country.name.toUpperCase() === countryName.trim().toUpperCase())?.code
    ?? countries.find((country) => country.isActive)?.code
    ?? "USA";
}
