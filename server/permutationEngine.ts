/**
 * Email Permutation Engine
 * Matches Google Sheets Permutator logic exactly
 * Hybrid strategy: 10 core patterns + 16 additional patterns if needed
 */

export interface LeadInput {
  firstName: string;
  lastName: string;
  companyWebsite: string;
  companySize?: string;
}

export interface EmailPermutation {
  email: string;
  pattern: string;
  score: number;
}

/**
 * Pattern prevalence map - EXACT MATCH with Google Sheets
 * Source: Interseller analysis of 5M+ companies
 * Scores multiplied by 1000 for integer comparison
 */
const PATTERN_PREVALENCE_MAP: Record<string, Record<string, number>> = {
  // === 10 CORE PATTERNS (from Google Sheets) ===
  'firstname': {
    '1-50': 600,
    '51-500': 120,
    '501+': 57,
    'default': 200
  },
  'flastname': {
    '1-50': 200,
    '51-500': 430,
    '501+': 350,
    'default': 250
  },
  'firstname.lastname': {
    '1-50': 180,
    '51-500': 330,
    '501+': 500,
    'default': 350
  },
  'firstname.l': {
    'default': 25
  },
  'firstnamelastname': {
    'default': 25
  },
  'firstname_lastname': {
    'default': 20
  },
  'f.lastname': {
    'default': 15
  },
  'lastname': {
    'default': 15
  },
  'lastname.firstname': {
    'default': 5
  },
  'firstnamel': {
    'default': 5
  },
  
  // === 16 ADDITIONAL PATTERNS (fallback if core patterns fail) ===
  'lastnamefirstname': {
    '1-50': 40,
    '51-500': 60,
    '501+': 90,
    'default': 50
  },
  'lastname_firstname': {
    '1-50': 35,
    '51-500': 55,
    '501+': 85,
    'default': 45
  },
  'firstname-lastname': {
    '1-50': 85,
    '51-500': 105,
    '501+': 65,
    'default': 75
  },
  'lastname-firstname': {
    '1-50': 30,
    '51-500': 50,
    '501+': 80,
    'default': 40
  },
  'finitial.lastname': {
    '1-50': 120,
    '51-500': 140,
    '501+': 180,
    'default': 140
  },
  'firstname.linitial': {
    '1-50': 110,
    '51-500': 130,
    '501+': 170,
    'default': 130
  },
  'linitial.firstname': {
    '1-50': 55,
    '51-500': 85,
    '501+': 135,
    'default': 85
  },
  'lastname.finitial': {
    '1-50': 60,
    '51-500': 90,
    '501+': 140,
    'default': 90
  },
  'finitial_lastname': {
    '1-50': 110,
    '51-500': 130,
    '501+': 160,
    'default': 120
  },
  'firstname_linitial': {
    '1-50': 100,
    '51-500': 120,
    '501+': 150,
    'default': 115
  },
  'lastname_finitial': {
    '1-50': 50,
    '51-500': 75,
    '501+': 120,
    'default': 75
  },
  'linitial_firstname': {
    '1-50': 50,
    '51-500': 80,
    '501+': 130,
    'default': 80
  },
  'finitial-lastname': {
    '1-50': 105,
    '51-500': 125,
    '501+': 155,
    'default': 115
  },
  'firstname-linitial': {
    '1-50': 95,
    '51-500': 115,
    '501+': 145,
    'default': 110
  },
  'lastname-finitial': {
    '1-50': 45,
    '51-500': 70,
    '501+': 115,
    'default': 70
  },
  'linitial-firstname': {
    '1-50': 45,
    '51-500': 75,
    '501+': 125,
    'default': 75
  },
};

/**
 * 10 CORE email patterns (exact match with Google Sheets)
 * These are tried FIRST
 */
const CORE_EMAIL_PATTERNS: Array<{ name: string; format: string }> = [
  { name: 'firstname.lastname', format: '{first}.{last}' },
  { name: 'flastname', format: '{f}{last}' },
  { name: 'firstname', format: '{first}' },
  { name: 'firstnamelastname', format: '{first}{last}' },
  { name: 'firstname.l', format: '{first}.{l}' },
  { name: 'firstname_lastname', format: '{first}_{last}' },
  { name: 'f.lastname', format: '{f}.{last}' },
  { name: 'lastname', format: '{last}' },
  { name: 'lastname.firstname', format: '{last}.{first}' },
  { name: 'firstnamel', format: '{first}{l}' },
];

/**
 * 16 ADDITIONAL patterns (tried only if core patterns fail)
 */
const ADDITIONAL_EMAIL_PATTERNS: Array<{ name: string; format: string }> = [
  { name: 'lastnamefirstname', format: '{last}{first}' },
  { name: 'lastname_firstname', format: '{last}_{first}' },
  { name: 'firstname-lastname', format: '{first}-{last}' },
  { name: 'lastname-firstname', format: '{last}-{first}' },
  { name: 'finitial.lastname', format: '{f}.{last}' },
  { name: 'firstname.linitial', format: '{first}.{l}' },
  { name: 'linitial.firstname', format: '{l}.{first}' },
  { name: 'lastname.finitial', format: '{last}.{f}' },
  { name: 'finitial_lastname', format: '{f}_{last}' },
  { name: 'firstname_linitial', format: '{first}_{l}' },
  { name: 'lastname_finitial', format: '{last}_{f}' },
  { name: 'linitial_firstname', format: '{l}_{first}' },
  { name: 'finitial-lastname', format: '{f}-{last}' },
  { name: 'firstname-linitial', format: '{first}-{l}' },
  { name: 'lastname-finitial', format: '{last}-{f}' },
  { name: 'linitial-firstname', format: '{l}-{first}' },
];

/**
 * Preprocesses name (lowercase, trim) - EXACT MATCH with Google Sheets
 */
function preprocessName(name: string): string {
  if (!name) return '';
  return name.toString().trim().toLowerCase();
}

/**
 * Preprocesses domain (extract clean domain) - EXACT MATCH with Google Sheets
 */
export function preprocessDomain(website: string): string {
  if (!website) return '';
  
  let domain = website.toString().trim().toLowerCase();
  
  // Remove protocol
  domain = domain.replace(/^https?:\/\//, '');
  
  // Remove www.
  domain = domain.replace(/^www\./, '');
  
  // Remove path
  domain = domain.split('/')[0];
  
  // Remove port
  domain = domain.split(':')[0];
  
  return domain;
}

/**
 * Normalizes company size - EXACT MATCH with Google Sheets logic
 */
function getCompanySizeKey(companySizeRaw?: string): string {
  if (!companySizeRaw) return 'default';
  
  const sizeString = companySizeRaw.toString().trim();
  
  // 1. Check for range strings (e.g., "1-50", "501+")
  // IMPORTANT: Check longer patterns FIRST to avoid false matches ("51-500" contains "1-50")
  if (sizeString.includes('51-500') || sizeString.includes('201-500')) {
    return '51-500';
  } else if (sizeString.includes('501+') || sizeString.includes('1001-') || sizeString.includes('5001-')) {
    return '501+';
  } else if (sizeString.includes('1-50') || sizeString.includes('1-10') || sizeString.includes('2-10')) {
    return '1-50';
  }
  
  // 2. Check for single numbers (e.g., "31", "150", "1200")
  const sizeNumber = parseInt(sizeString);
  if (!isNaN(sizeNumber)) {
    if (sizeNumber >= 1 && sizeNumber <= 50) {
      return '1-50';
    } else if (sizeNumber >= 51 && sizeNumber <= 500) {
      return '51-500';
    } else if (sizeNumber >= 501) {
      return '501+';
    }
  }
  
  // 3. Fallback to default
  return 'default';
}

/**
 * Generates a single email address from pattern
 */
function generateEmail(firstName: string, lastName: string, domain: string, pattern: string): string {
  const firstInitial = firstName.charAt(0);
  const lastInitial = lastName.charAt(0);
  
  let email = pattern
    .replace(/{first}/g, firstName)
    .replace(/{last}/g, lastName)
    .replace(/{f}/g, firstInitial)
    .replace(/{l}/g, lastInitial);
  
  return email + '@' + domain;
}

/**
 * Gets the dynamic score based on pattern and company size
 */
function getDynamicScore(patternName: string, companySizeKey: string): number {
  const patternData = PATTERN_PREVALENCE_MAP[patternName];
  
  if (!patternData) {
    return 0;
  }
  
  // 1. Try to get the score for the specific size key
  let score = patternData[companySizeKey];
  
  // 2. If not found, fall back to the default score
  if (score === undefined) {
    score = patternData['default'] || 0;
  }
  
  return score;
}

/**
 * Generates CORE 10 email permutations (highest priority)
 */
export function generateCorePermutations(lead: LeadInput): EmailPermutation[] {
  const firstName = preprocessName(lead.firstName);
  const lastName = preprocessName(lead.lastName);
  const domain = preprocessDomain(lead.companyWebsite);
  const companySizeKey = getCompanySizeKey(lead.companySize);
  
  if (!firstName || !lastName || !domain) {
    throw new Error('Invalid lead data: firstName, lastName, and companyWebsite are required');
  }
  
  const permutations: EmailPermutation[] = [];
  
  for (const pattern of CORE_EMAIL_PATTERNS) {
    const email = generateEmail(firstName, lastName, domain, pattern.format);
    const score = getDynamicScore(pattern.name, companySizeKey);
    
    permutations.push({
      email,
      pattern: pattern.name,
      score,
    });
  }
  
  // Sort by score descending (highest probability first)
  permutations.sort((a, b) => b.score - a.score);
  
  return permutations;
}

/**
 * Generates ADDITIONAL 16 email permutations (fallback)
 */
export function generateAdditionalPermutations(lead: LeadInput): EmailPermutation[] {
  const firstName = preprocessName(lead.firstName);
  const lastName = preprocessName(lead.lastName);
  const domain = preprocessDomain(lead.companyWebsite);
  const companySizeKey = getCompanySizeKey(lead.companySize);
  
  if (!firstName || !lastName || !domain) {
    throw new Error('Invalid lead data: firstName, lastName, and companyWebsite are required');
  }
  
  const permutations: EmailPermutation[] = [];
  
  for (const pattern of ADDITIONAL_EMAIL_PATTERNS) {
    const email = generateEmail(firstName, lastName, domain, pattern.format);
    const score = getDynamicScore(pattern.name, companySizeKey);
    
    permutations.push({
      email,
      pattern: pattern.name,
      score,
    });
  }
  
  // Sort by score descending (highest probability first)
  permutations.sort((a, b) => b.score - a.score);
  
  return permutations;
}

/**
 * Generates ALL 26 email permutations (10 core + 16 additional)
 * This is now the PRIMARY function for maximum hit rate
 */
export function generateAllPermutations(lead: LeadInput): EmailPermutation[] {
  const firstName = preprocessName(lead.firstName);
  const lastName = preprocessName(lead.lastName);
  const domain = preprocessDomain(lead.companyWebsite);
  const companySizeKey = getCompanySizeKey(lead.companySize);
  
  if (!firstName || !lastName || !domain) {
    throw new Error('Invalid lead data: firstName, lastName, and companyWebsite are required');
  }
  
  const permutations: EmailPermutation[] = [];
  
  // Combine all patterns (core + additional)
  const allPatterns = [...CORE_EMAIL_PATTERNS, ...ADDITIONAL_EMAIL_PATTERNS];
  
  for (const pattern of allPatterns) {
    const email = generateEmail(firstName, lastName, domain, pattern.format);
    const score = getDynamicScore(pattern.name, companySizeKey);
    
    permutations.push({
      email,
      pattern: pattern.name,
      score,
    });
  }
  
  // Sort by score descending (highest probability first)
  permutations.sort((a, b) => b.score - a.score);
  
  return permutations;
}

/**
 * @deprecated Use generateAllPermutations() instead
 */
export function generatePermutations(lead: LeadInput): EmailPermutation[] {
  return generateAllPermutations(lead);
}
