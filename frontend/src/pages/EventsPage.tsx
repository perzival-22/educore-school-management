import React, { useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Card, CardBody, CardHeader } from '@/components/common/Card'
import Button from '@/components/common/Button'
import Modal from '@/components/common/Modal'
import Input from '@/components/common/Input'
import Badge from '@/components/common/Badge'
import { useAuth } from '@/hooks/useAuth'
import { eventsApi } from '@/services/api'
import { Role, Event, EventStatus } from '@/types'

const eventSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  description: z.string().optional(),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().min(1, 'End date is required'),
  location: z.string().optional(),
  category: z.string().optional(),
})

type EventForm = z.infer<typeof eventSchema>

export default function EventsPage() {
  const { user } = useAuth()
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [page, setPage] = useState(1)

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<EventForm>({
    resolver: zodResolver(eventSchema),
  })

  const { data: eventsData, isLoading } = useQuery({
    queryKey: ['events', page],
    queryFn: () => eventsApi.getEvents({ page, limit: 10 }),
  })

  const createEventMutation = useMutation({
    mutationFn: (data: EventForm) => eventsApi.createEvent({ ...data, status: EventStatus.PLANNED }),
    onSuccess: () => {
      alert('Event created successfully')
      reset()
      setIsModalOpen(false)
    },
    onError: (error: any) => {
      alert(`Error: ${error.message}`)
    },
  })

  const events = eventsData?.items || []
  const pagination = eventsData?.pagination || { page: 1, pages: 1 }

  // Separate upcoming and past events
  const now = new Date()
  const upcomingEvents = events.filter((e) => new Date(e.startDate) >= now)
  const pastEvents = events.filter((e) => new Date(e.startDate) < now)

  const isAdmin = [Role.SCHOOL_ADMIN, Role.HEAD_OF_DEPARTMENT].includes(user?.role as Role)

  const EventCard = ({ event }: { event: Event }) => (
    <Card>
      <CardBody className="space-y-3">
        <div className="flex justify-between items-start gap-2">
          <div className="flex-1">
            <h3 className="font-semibold text-neutral-900">{event.title}</h3>
            {event.location && <p className="text-sm text-neutral-600">📍 {event.location}</p>}
          </div>
          <Badge
            variant={
              event.status === EventStatus.PLANNED
                ? 'info'
                : event.status === EventStatus.ONGOING
                  ? 'warning'
                  : event.status === EventStatus.COMPLETED
                    ? 'success'
                    : 'danger'
            }
            size="sm"
          >
            {event.status.replace(/_/g, ' ')}
          </Badge>
        </div>

        {event.description && (
          <p className="text-sm text-neutral-700 line-clamp-2">{event.description}</p>
        )}

        <div className="text-xs text-neutral-600 space-y-1">
          <p>
            📅{' '}
            {new Date(event.startDate).toLocaleDateString()} -{' '}
            {new Date(event.endDate).toLocaleDateString()}
          </p>
          {event.category && <p className="text-primary-600">Category: {event.category}</p>}
        </div>
      </CardBody>
    </Card>
  )

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-neutral-900">Events</h1>
          <p className="text-neutral-600">Manage school events and activities</p>
        </div>
        {isAdmin && (
          <Button onClick={() => setIsModalOpen(true)}>Add Event</Button>
        )}
      </div>

      {/* Upcoming Events */}
      <div>
        <h2 className="text-xl font-semibold text-neutral-900 mb-4">Upcoming Events</h2>
        {upcomingEvents.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {upcomingEvents.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        ) : (
          <Card>
            <CardBody className="text-center text-neutral-500 py-8">
              No upcoming events
            </CardBody>
          </Card>
        )}
      </div>

      {/* Past Events */}
      {pastEvents.length > 0 && (
        <div>
          <h2 className="text-xl font-semibold text-neutral-900 mb-4">Past Events</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pastEvents.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        </div>
      )}

      {/* Add Event Modal */}
      {isAdmin && (
        <Modal
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false)
            reset()
          }}
          title="Add Event"
          size="lg"
        >
          <form onSubmit={handleSubmit((data) => createEventMutation.mutate(data))} className="space-y-4">
            <Input
              label="Event Title"
              {...register('title')}
              error={errors.title?.message}
            />

            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1.5">
                Description
              </label>
              <textarea
                {...register('description')}
                rows={4}
                className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                placeholder="Event description"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Start Date"
                type="datetime-local"
                {...register('startDate')}
                error={errors.startDate?.message}
              />

              <Input
                label="End Date"
                type="datetime-local"
                {...register('endDate')}
                error={errors.endDate?.message}
              />
            </div>

            <Input
              label="Location"
              {...register('location')}
              error={errors.location?.message}
            />

            <Input
              label="Category"
              {...register('category')}
              error={errors.category?.message}
            />

            <div className="flex justify-end gap-3 mt-6">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setIsModalOpen(false)
                  reset()
                }}
              >
                Cancel
              </Button>
              <Button type="submit" isLoading={createEventMutation.isPending}>
                Create Event
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
