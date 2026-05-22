export const UserRole = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  SCHOOL_ADMIN: 'SCHOOL_ADMIN',
  REGISTRAR: 'REGISTRAR',
  BURSAR: 'BURSAR',
  TEACHER: 'TEACHER',
  HEAD_OF_DEPARTMENT: 'HEAD_OF_DEPARTMENT',
  PARENT: 'PARENT',
} as const;

export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export interface AuthUser {
  id: string
  email: string
  role: UserRole
  schoolId: string | null
  firstName: string
  lastName: string
  iat?: number
  exp?: number
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser
    }
  }
}
