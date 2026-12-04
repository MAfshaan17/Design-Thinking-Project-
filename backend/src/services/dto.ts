export function publicIssue(issue: any) {
  return {
    publicId: issue.publicId,
    title: issue.publicTitle,
    description: issue.publicDescription,
    location: issue.publicLocation,
    category: issue.category,
    status: issue.status,
    priority: issue.priority,
    supportCount: issue.supportCount,
    updatedAt: issue.updatedAt,
    createdAt: issue.createdAt,
    closureType: issue.closureType,
    hasPhoto: !!issue.approvedMedia,
  };
}
export function privateIssue(issue: any) {
  return {
    id: String(issue._id),
    publicId: issue.publicId,
    title: issue.title,
    description: issue.description,
    category: issue.category,
    location: issue.location,
    locationText: issue.locationText,
    status: issue.status,
    priority: issue.priority,
    suggestedPriority: issue.suggestedPriority,
    department: issue.department,
    assignedStaff: issue.assignedStaff,
    moderation: issue.moderation,
    publicVisible: issue.publicVisible,
    publicTitle: issue.publicTitle,
    publicDescription: issue.publicDescription,
    publicLocation: issue.publicLocation,
    supportCount: issue.supportCount,
    createdAt: issue.createdAt,
    updatedAt: issue.updatedAt,
    closureType: issue.closureType,
    resolutionAt: issue.resolutionAt,
    resolution: issue.resolution
      ? {
          description: issue.resolution.description,
          completedAt: issue.resolution.completedAt,
          mediaId: issue.resolution.media
            ? String(issue.resolution.media)
            : undefined,
        }
      : undefined,
    mediaId: issue.media ? String(issue.media) : undefined,
    version: issue.version,
  };
}
export function staffDto(admin: any) {
  return {
    id: String(admin._id),
    name: admin.name,
    email: admin.email,
    role: admin.role,
    department: admin.department,
    active: admin.active,
  };
}
