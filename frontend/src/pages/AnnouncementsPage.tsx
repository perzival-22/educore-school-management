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
import { announcementsApi } from '@/services/api'
import { Announcement, AnnouncementStatus, Role } from '@/types'

const announcementSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  content: z.string().min(1, 'Content is required'),
  status: z.nativeEnum(AnnouncementStatus),
})

type AnnouncementForm = z.infer<typeof announcementSchema>

export default function AnnouncementsPage() {
  const { user } = useAuth()
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<Announcement | null>(null)
  const [page, setPage] = useState(1)

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<AnnouncementForm>({
    resolver: zodResolver(announcementSchema),
    defaultValues: {
      status: AnnouncementStatus.PUBLISHED,
    },
  })

  const handleCreateAnnouncement = (data: AnnouncementForm) => {
    createAnnouncementMutation.mutate(data)
  }

  const { data: announcementsData, isLoading } = useQuery({
    queryKey: ['announcements', page],
    queryFn: () => announcementsApi.getAnnouncements({ page, limit: 10, status: 'PUBLISHED' }),
  })

  const createAnnouncementMutation = useMutation({
    mutationFn: (data: AnnouncementForm) => announcementsApi.createAnnouncement(data),
    onSuccess: () => {
      alert('Announcement created successfully')
      reset()
      setIsModalOpen(false)
    },
    onError: (error: any) => {
      alert(`Error: ${error.message}`)
    },
  })

  const announcements = announcementsData?.items || []
  const pagination = announcementsData?.pagination || { page: 1, pages: 1 }

  const isAdmin = [Role.SCHOOL_ADMIN, Role.HEAD_OF_DEPARTMENT].includes(user?.role as Role)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-neutral-900">Announcements</h1>
          <p className="text-neutral-600">View and manage school announcements</p>
        </div>
        {isAdmin && (
          <Button onClick={() => setIsModalOpen(true)}>New Announcement</Button>
        )}
      </div>

      {/* Announcements List */}
      <div className="space-y-4">
        {isLoading ? (
          <Card>
            <CardBody className="text-center py-8">
              <div className="inline-flex items-center justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
              </div>
            </CardBody>
          </Card>
        ) : announcements.length > 0 ? (
          announcements.map((announcement) => (
            <Card
              key={announcement.id}
              className="cursor-pointer hover:shadow-md transition-shadow"
              onClick={() => setSelectedAnnouncement(announcement)}
            >
              <CardBody className="space-y-3">
                <div className="flex justify-between items-start gap-2">
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold text-neutral-900">{announcement.title}</h3>
                    <p className="text-sm text-neutral-600 line-clamp-2">{announcement.content}</p>
                  </div>
                  <Badge
                    variant={
                      announcement.status === 'PUBLISHED'
                        ? 'success'
                        : announcement.status === 'DRAFT'
                          ? 'warning'
                          : 'neutral'
                    }
                    size="sm"
                  >
                    {announcement.status}
                  </Badge>
                </div>

                <div className="text-xs text-neutral-500 space-y-1">
                  <p>
                    Published: {new Date(announcement.publishedAt || announcement.createdAt).toLocaleDateString()}
                  </p>
                  {announcement.targetAudience && (
                    <p>For: {announcement.targetAudience.join(', ')}</p>
                  )}
                </div>
              </CardBody>
            </Card>
          ))
        ) : (
          <Card>
            <CardBody className="text-center text-neutral-500 py-12">
              No announcements found
            </CardBody>
          </Card>
        )}
      </div>

      {/* Pagination */}
      {pagination.pages > 1 && (
        <div className="flex justify-between items-center">
          <p className="text-sm text-neutral-600">
            Page {pagination.page} of {pagination.pages}
          </p>
          <div className="space-x-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page === pagination.pages}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* New Announcement Modal */}
      {isAdmin && (
        <Modal
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false)
            reset()
          }}
          title="New Announcement"
          size="lg"
        >
          <form onSubmit={handleSubmit(handleCreateAnnouncement)} className="space-y-4">
            <Input
              label="Title"
              {...register('title')}
              error={errors.title?.message}
            />

            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1.5">
                Content
              </label>
              <textarea
                {...register('content')}
                rows={6}
                className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                placeholder="Announcement content"
              />
              {errors.content && (
                <p className="text-sm text-danger-600 mt-1">{errors.content.message}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                Status
              </label>
              <select
                {...register('status')}
                className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                <option value="DRAFT">Draft</option>
                <option value="PUBLISHED">Published</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>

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
              <Button type="submit" isLoading={createAnnouncementMutation.isPending}>
                Create Announcement
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Announcement Detail Modal */}
      <Modal
        isOpen={!!selectedAnnouncement}
        onClose={() => setSelectedAnnouncement(null)}
        title={selectedAnnouncement?.title}
        size="lg"
      >
        {selectedAnnouncement && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Badge
                variant={
                  selectedAnnouncement.status === 'PUBLISHED'
                    ? 'success'
                    : selectedAnnouncement.status === 'DRAFT'
                      ? 'warning'
                      : 'neutral'
                }
                size="sm"
              >
                {selectedAnnouncement.status}
              </Badge>
              <span className="text-sm text-neutral-600">
                {new Date(selectedAnnouncement.publishedAt || selectedAnnouncement.createdAt).toLocaleDateString()}
              </span>
            </div>

            <div className="prose prose-sm max-w-none">
              <p className="text-neutral-700 whitespace-pre-wrap">{selectedAnnouncement.content}</p>
            </div>

            {selectedAnnouncement.targetAudience && selectedAnnouncement.targetAudience.length > 0 && (
              <div className="border-t border-neutral-200 pt-4">
                <p className="text-sm font-medium text-neutral-600 mb-2">Target Audience</p>
                <div className="flex flex-wrap gap-2">
                  {selectedAnnouncement.targetAudience.map((role) => (
                    <Badge key={role} variant="info" size="sm">
                      {role}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setSelectedAnnouncement(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
