export interface RegistrationDraft {
  email: string;
  password: string;
  name: string;
  phoneNumber: string;
}

let draft: RegistrationDraft | null = null;

export function setRegistrationDraft(data: RegistrationDraft): void {
  draft = { ...data };
}

export function getRegistrationDraft(): RegistrationDraft | null {
  return draft;
}

export function clearRegistrationDraft(): void {
  draft = null;
}
