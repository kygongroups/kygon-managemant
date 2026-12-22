import React from 'react';
import { FolderGit2 } from 'lucide-react';
import { EmptyState, PageHeader } from '@/components/ui';

export const MyProjectsPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <PageHeader
        title="My Project"
        subtitle="Track and manage your personal Kygon projects."
      />
      <EmptyState
        title="No projects added yet"
        description="Your personal projects will appear here."
      />
      <div className="hidden">
        <FolderGit2 />
      </div>
    </div>
  );
};
