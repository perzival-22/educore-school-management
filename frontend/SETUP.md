# EduCore Frontend - Setup Guide

## Project Overview

A modern, professional React 18 + TypeScript + Tailwind CSS frontend for the EduCore School Management System. Built with Vite for fast development and optimal performance.

## Quick Start

### Prerequisites
- Node.js 16+
- npm or yarn package manager

### Installation

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview

# Run tests
npm run test

# Run tests with UI
npm run test:ui
```

The dev server will be available at `http://localhost:5173` with API proxy to `http://localhost:3001`.

## Project Structure

```
frontend/
├── public/                 # Static assets (icons, manifest)
├── src/
│   ├── components/
│   │   ├── auth/          # Login, ProtectedRoute
│   │   ├── common/        # Reusable UI components
│   │   └── layout/        # Sidebar, Header, DashboardLayout
│   ├── contexts/          # React contexts (Auth)
│   ├── hooks/             # Custom hooks (useAuth)
│   ├── lib/               # Utilities and API client
│   ├── stores/            # Zustand state management
│   ├── types/             # TypeScript interfaces
│   ├── App.tsx            # Main app routing
│   ├── main.tsx           # Entry point
│   └── index.css          # Global styles
├── index.html             # HTML entry point
├── tailwind.config.js     # Tailwind configuration
├── tsconfig.json          # TypeScript config
├── vite.config.ts         # Vite configuration
└── package.json           # Dependencies
```

## Key Features

### Authentication
- Login form with email/password validation
- Auth context for global state management
- Protected routes with role-based access control
- Token management (access + refresh tokens)
- Auto-refresh token logic

### Components
- **Common**: Button, Input, Card, Modal, Table, Badge, Alert, EmptyState, etc.
- **Layout**: Responsive sidebar, header, dashboard layout
- **Auth**: Login page, protected route wrapper

### Styling
- Tailwind CSS with custom school-friendly color palette
- Responsive design with mobile-first approach
- Custom Tailwind components in index.css

### State Management
- React Context for authentication
- Zustand for UI state (sidebar, theme, notifications)

### API Integration
- Axios instance with interceptors
- Auth token handling
- Error normalization
- API endpoint functions organized by resource

## Configuration Files

### vite.config.ts
- React plugin enabled
- API proxy to backend (localhost:3001)
- Path aliases (@/ -> src/)

### tailwind.config.js
- Extended color palette (primary blue, success green, warning/danger reds)
- Custom fonts, shadows, and border radius

### tsconfig.json
- Strict type checking enabled
- Path aliases configured
- Modern JavaScript target (ES2020)

## Environment Variables

Copy `.env.example` to `.env.local` and configure:

```env
VITE_API_BASE_URL=http://localhost:3001/api
VITE_APP_NAME=EduCore
VITE_APP_VERSION=1.0.0
```

## Role-Based Access Control

The app supports 7 user roles with different permissions:
- **SUPER_ADMIN**: Full system access
- **SCHOOL_ADMIN**: School-wide administration
- **REGISTRAR**: Student enrollment and records
- **BURSAR**: Finance and payments
- **TEACHER**: Class and grade management
- **HEAD_OF_DEPARTMENT**: Department oversight
- **PARENT**: View child's grades and fees

Routes are protected with `ProtectedRoute` component that validates user role.

## Available Routes

### Public
- `/login` - Login page

### Protected (varies by role)
- `/dashboard` - Dashboard
- `/students`, `/students/:id` - Student management
- `/teachers`, `/teachers/:id` - Teacher management
- `/classes`, `/classes/:id` - Class management
- `/attendance`, `/attendance/mark/:classId` - Attendance
- `/grades`, `/grades/entry/:classId/:subjectId` - Grades
- `/finance`, `/finance/student/:studentId` - Finance
- `/admissions` - Admissions
- `/events` - Events
- `/announcements` - Announcements
- `/risk-dashboard` - Risk management
- `/reports` - Reports
- `/parent` - Parent portal
- `/settings` - Settings
- `/users` - User management

## API Integration

The `src/lib/api.ts` file provides:
- Configured axios instance with auth interceptors
- Organized API endpoint functions by resource
- Automatic token refresh on 401 errors
- Error normalization

Usage example:
```typescript
import { studentsApi } from '@/lib/api'

const response = await studentsApi.list(1, 10)
const student = await studentsApi.get(studentId)
```

## Type Safety

All TypeScript types are centralized in `src/types/index.ts`:
- User roles and statuses enums
- API request/response interfaces
- Entity models (Student, Teacher, Class, etc.)
- Pagination and error types

## Styling System

### Color Palette
- **Primary**: Blues for main actions
- **Success**: Greens for positive states
- **Warning**: Oranges for caution
- **Danger**: Reds for errors
- **Neutral**: Grays for backgrounds and text

### Responsive Design
- Mobile-first approach
- Sidebar collapses on mobile
- Tailwind's responsive prefixes (sm:, md:, lg:, etc.)

## Development Tips

### Adding a New Page
1. Create component in `src/components/pages/`
2. Add route in `App.tsx`
3. Wrap with `ProtectedRoute` if needed
4. Use `DashboardLayout` for authenticated pages

### Adding API Calls
1. Create API function in `src/lib/api.ts`
2. Use in component with `useQuery` or `useMutation`
3. Handle errors with error boundary

### Styling Components
1. Use Tailwind utility classes
2. Use `cn()` utility to merge classes safely
3. Keep component styles in component files
4. Add complex styles to `src/index.css`

## Performance Optimizations

- React Query for server state management and caching
- Lazy route loading (can be added)
- Image optimization (via CDN)
- CSS purging in production
- Code splitting with dynamic imports

## Testing

Vitest is configured for unit testing:
```bash
npm run test              # Run tests once
npm run test:ui          # Run with UI dashboard
```

## Browser Support

- Modern browsers (Chrome, Firefox, Safari, Edge)
- ES2020 JavaScript
- Mobile browsers (iOS Safari, Chrome Mobile)

## Build & Deployment

```bash
# Build for production
npm run build

# Output in dist/ directory
# Ready for deployment to static hosting
```

## Troubleshooting

### API not connecting
- Ensure backend is running on localhost:3001
- Check VITE_API_BASE_URL in environment

### Styling issues
- Clear node_modules and reinstall
- Rebuild Tailwind with `npm run build`

### Type errors
- Run `npm run lint` to check TypeScript
- Ensure all imports are properly typed

## Next Steps

1. Set up backend API (see backend README)
2. Create actual page components
3. Implement API integration for each page
4. Add form validation schemas
5. Configure error handling and logging
6. Set up analytics and monitoring
7. Configure deployment pipeline

## Support

For issues or questions, contact the development team or check the project documentation.
