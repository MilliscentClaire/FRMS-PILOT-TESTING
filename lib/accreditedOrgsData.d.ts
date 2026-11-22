export interface AccreditedOrgRecord {
  name: string;
  category: 'Academic' | 'Non-Academic' | 'Fraternity / Sorority' | 'Student Government & Councils' | 'School Publication';
  department: string;
  presidentName: string;
  presidentEmail: string;
  presidentTitle: string;
  adviserName: string;
  adviserEmail: string;
  adviserListed: boolean;
}
export const OSA_ADVISER_FALLBACK: { name: string; email: string };
export const ACCREDITED_ORGANIZATIONS_DATA: AccreditedOrgRecord[];
