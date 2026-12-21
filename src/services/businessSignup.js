/**
 * Applies business-specific fields onto the /api/auth/register request payload.
 * Secondary Business accounts omit registrationNumber (Business ID Number), while
 * Primary Business accounts preserve optional registrationNumber and verification metadata.
 */
export function buildBusinessRegistrationPayload(
  basePayload,
  {
    businessFlow = 'secondary',
    formData = {},
    primaryBusinessData = {},
    onboardingData = {},
  } = {}
) {
  const payload = {
    ...basePayload,
    accountType: 'BUSINESS',
    businessFlow,
    ownerFirstName: formData.firstName,
    ownerLastName: formData.lastName,
    businessName: formData.businessName,
    domain: 'bnxmail.com',
  };

  if (businessFlow === 'primary') {
    payload.businessSize = primaryBusinessData.size;
    payload.gstin = primaryBusinessData.gstin;
    payload.registrationNumber = formData.registrationNumber;
    payload.businessType = onboardingData.businessType;
    payload.industry = onboardingData.industry;
    payload.companySize = onboardingData.companySize;
    payload.businessWebsite = onboardingData.businessWebsite;
    payload.businessAddress = onboardingData.businessAddress;
  }

  return payload;
}
