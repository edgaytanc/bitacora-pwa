export const USER_FIELD_LIMITS = {
  usernameMin: 3,
  usernameMax: 150,
  firstNameMax: 150,
  lastNameMax: 150,
  emailMax: 254,
  passwordMin: 8,
  passwordMax: 128,
} as const;

export const USERNAME_REGEX = /^[a-zA-Z0-9._@+-]+$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type UserFieldKey = 'firstName' | 'lastName' | 'username' | 'email' | 'password';
export type UserFieldErrors = Partial<Record<UserFieldKey, string>>;

export type ResetPasswordFieldKey = 'newPassword' | 'confirmPassword';
export type ResetPasswordFieldErrors = Partial<Record<ResetPasswordFieldKey, string>>;

export function validateUserForm(
  values: {
    firstName: string;
    lastName: string;
    username: string;
    email: string;
    password: string;
  },
  isEdit: boolean
): UserFieldErrors {
  const errors: UserFieldErrors = {};

  const trimmedFirst = values.firstName.trim();
  const trimmedLast = values.lastName.trim();
  const rawUsername = values.username;
  const trimmedUsername = rawUsername.trim();
  const trimmedEmail = values.email.trim();

  if (trimmedFirst.length > USER_FIELD_LIMITS.firstNameMax) {
    errors.firstName = `Máximo ${USER_FIELD_LIMITS.firstNameMax} caracteres.`;
  }

  if (trimmedLast.length > USER_FIELD_LIMITS.lastNameMax) {
    errors.lastName = `Máximo ${USER_FIELD_LIMITS.lastNameMax} caracteres.`;
  }

  if (!isEdit) {
    if (!trimmedUsername) {
      errors.username = 'El nombre de usuario es obligatorio.';
    } else if (/\s/.test(rawUsername)) {
      errors.username = 'El nombre de usuario no puede contener espacios.';
    } else if (trimmedUsername.length < USER_FIELD_LIMITS.usernameMin) {
      errors.username = `Debe tener al menos ${USER_FIELD_LIMITS.usernameMin} caracteres.`;
    } else if (trimmedUsername.length > USER_FIELD_LIMITS.usernameMax) {
      errors.username = `Máximo ${USER_FIELD_LIMITS.usernameMax} caracteres.`;
    } else if (!USERNAME_REGEX.test(trimmedUsername)) {
      errors.username = 'Solo se permiten letras, números y los símbolos . _ @ + -';
    }
  }

  if (trimmedEmail) {
    if (trimmedEmail.length > USER_FIELD_LIMITS.emailMax) {
      errors.email = `Máximo ${USER_FIELD_LIMITS.emailMax} caracteres.`;
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = 'Ingresa un correo electrónico con formato válido.';
    }
  }

  if (!isEdit) {
    if (!values.password) {
      errors.password = 'La contraseña inicial es obligatoria.';
    } else if (values.password.length < USER_FIELD_LIMITS.passwordMin) {
      errors.password = `Debe tener al menos ${USER_FIELD_LIMITS.passwordMin} caracteres.`;
    } else if (values.password.length > USER_FIELD_LIMITS.passwordMax) {
      errors.password = `Máximo ${USER_FIELD_LIMITS.passwordMax} caracteres.`;
    }
  }

  return errors;
}

export function validateResetPasswordForm(values: {
  newPassword: string;
  confirmPassword: string;
}): ResetPasswordFieldErrors {
  const errors: ResetPasswordFieldErrors = {};

  if (!values.newPassword) {
    errors.newPassword = 'La nueva contraseña es obligatoria.';
  } else if (values.newPassword.length < USER_FIELD_LIMITS.passwordMin) {
    errors.newPassword = `Debe tener al menos ${USER_FIELD_LIMITS.passwordMin} caracteres.`;
  } else if (values.newPassword.length > USER_FIELD_LIMITS.passwordMax) {
    errors.newPassword = `Máximo ${USER_FIELD_LIMITS.passwordMax} caracteres.`;
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = 'Confirma la nueva contraseña.';
  } else if (values.newPassword !== values.confirmPassword) {
    errors.confirmPassword = 'Las contraseñas no coinciden.';
  }

  return errors;
}
