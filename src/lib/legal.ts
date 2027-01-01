/**
 * Facts the Terms and Privacy pages depend on. Change OPERATOR or CONTACT_EMAIL here and redeploy the web.
 * Bump LEGAL_VERSION when either page changes in a way people should agree to again.
 */
export const OPERATOR = "Ozenua Oluwatobi John";
export const CONTACT_EMAIL = "ozenuaoluwatobi@gmail.com";
export const LEGAL_UPDATED = "1 January 2027";
export const LEGAL_VERSION = "2027-01-01";
export const MIN_AGE = 13;

export const operatorName = () => OPERATOR || "the Scriptr team [operator name to be added]";
export const contact = () => CONTACT_EMAIL || "[contact email to be added]";
