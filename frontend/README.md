# EduCore School Management System - Frontend

A production-ready React 18 + TypeScript frontend for comprehensive school management.

## Overview

EduCore Frontend is a modern, professional web application built with:
- **React 18** - UI framework
- **TypeScript** - Type-safe development
- **Vite** - Next-generation build tool
- **Tailwind CSS** - Utility-first styling
- **React Router** - Client-side routing
- **Zustand + Context** - State management
- **React Hook Form + Zod** - Form validation

## Quick Start

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Run tests
npm run test
```

The app runs on `http://localhost:5173` with API proxy to `http://localhost:3001`.

## Key Features

### Authentication
- Secure login with email/password
- JWT token management with auto-refresh
- Role-based access control
- Protected routes

### Components Library
- 13 reusable UI components
- Fully typed with TypeScript
- Responsive design
- Tailwind CSS styling

### State Management
- React Context for auth
- Zustand for UI state
- React Query for server data

### API Integration
- Axios with interceptors
- Token refresh handling
- Error normalization
- Organized endpoints by resource

### Design
- Professional color palette
- Mobile-responsive layout
- Dark sidebar navigation
- Light content areas
- PWA ready

## Project Structure

```
src/
├── components/          # React components
│   ├── auth/           # Login, ProtectedRoute
│   ├── common/         # Reusable components
│   └── layout/         # Page layouts
├── contexts/           # React contexts
├── hooks/              # Custom hooks
├── lib/                # Utilities & API
├── stores/             # Zustand stores
├── types/              # TypeScript definitions
├── App.tsx             # Routes
├── main.tsx            # Entry point
└── index.css           # Global styles
```

## Supported Roles

- **SUPER_ADMIN** - Full system access
- **SCHOOL_ADMIN** - School administration
- **REGISTRAR** - Student enrollment
- **BURSAR** - Finance management
- **TEACHER** - Class & grade management
- **HEAD_OF_DEPARTMENT** - Department oversight
- **PARENT** - Child's grades & fees

## Routes

| Route | Role(s) |
|-------|---------|
| `/login` | Public |
| `/dashboard` | All |
| `/students`, `/students/:id` | Admin, Registrar |
| `/teachers`, `/teachers/:id` | Admin |
| `/classes`, `/classes/:id` | Admin, Registrar, HOD |
| `/attendance` | Admin, Teacher, HOD |
| `/grades` | Admin, Teacher, HOD, Parent |
| `/finance` | Admin, Bursar |
| `/admissions` | Admin, Registrar |
| `/events` | Admin |
| `/announcements` | Admin |
| `/risk-dashboard` | Admin |
| `/reports` | Admin, Bursar, HOD |
| `/settings` | Admin |
| `/users` | Admin |

## Component Examples

### Button
```tsx
import Button from '@/components/common/Button'

<Button variant="primary" size="md" isLoading={loading}>
  Click me
</Button>
```

### Input
```tsx
import Input from '@/components/common/Input'

<Input
  label="Email"
  type="email"
  error={errors.email}
  {...register('email')}
/>
```

### Card
```tsx
import { Card, CardHeader, CardBody } from '@/components/common/Card'

<Card>
  <CardHeader>Title</CardHeader>
  <CardBody>Content</CardBody>
</Card>
```

### Table
```tsx
import Table from '@/components/common/Table'

<Table
  columns={[
    { key: 'name', label: 'Name' },
    { key: 'email', label: 'Email' }
  ]}
  data={data}
  keyExtractor={(item) => item.id}
/>
```

## API Usage

```tsx
import { useQuery } from '@tanstack/react-query'
import { studentsApi } from '@/lib/api'

function StudentsList() {
  const { data, isLoading } = useQuery({
    queryKey: ['students'],
    queryFn: () => studentsApi.list(1, 10)
  })

  return (
    <div>
      {isLoading && <Spinner />}
      {data?.data.data.map(student => (
        <div key={student.id}>{student.firstName}</div>
      ))}
    </div>
  )
}
```

## Utilities

```tsx
import {
  cn,              // Merge Tailwind classes
  formatDate,      // Format dates
  formatCurrency,  // Format money
  getInitials,     // Get name initials
  capitalize,      // Capitalize strings
  enumToString,    // Convert enums to display text
} from '@/lib/utils'
```

## Configuration

### Environment Variables
```env
VITE_API_BASE_URL=http://localhost:3001/api
```

### TypeScript
- Strict mode enabled
- Path aliases: `@/` → `src/`
- ES2020 target

### Tailwind
- Custom color palette
- Extended spacing
- Custom shadows
- Custom components in `@layer`

## Development

### Add a New Page
1. Create component in `src/components/pages/`
2. Add route in `src/App.tsx`
3. Wrap with `ProtectedRoute` if needed
4. Use `DashboardLayout` for authenticated pages

### Add API Calls
1. Add endpoint in `src/lib/api.ts`
2. Use with `useQuery` or `useMutation`
3. Handle errors with Alert component

### Style Components
1. Use Tailwind utility classes
2. Use `cn()` for class merging
3. Add component styles to `src/index.css` as needed

## Performance

- React Query for server state caching
- Code splitting with dynamic imports
- CSS purging in production
- Optimized bundle size

## Browser Support

- Chrome/Edge 90+
- Firefox 88+
- Safari 14+
- Mobile browsers

## Testing

```bash
npm run test          # Run all tests
npm run test:ui       # UI dashboard
```

Vitest configured with React Testing Library.

## TypeScript

All code is fully typed. Key types in `src/types/index.ts`:
- User roles and statuses
- API request/response models
- Entity interfaces
- Utility types

## Security

- HTTPS ready (PWA manifest)
- Secure token storage
- CSRF protection ready
- Input validation with Zod
- Role-based access control

## Deployment

Build and deploy to any static host:
```bash
npm run build
# Deploy dist/ directory
```

## Documentation

- **SETUP.md** - Detailed setup guide
- **FILES_INDEX.md** - Complete file reference
- **README.md** - This file

## Support

For issues or questions, refer to:
1. SETUP.md for setup issues
2. FILES_INDEX.md for file reference
3. Component files for implementation examples
4. type/index.ts for available types

## License

Proprietary - EduCore School Management System

---

Built with ❤️ for schools
