import type { ResumeData } from '../../../types/resume';
import type { ApplicationStatus, JobApplication } from '../../../types/tracker';
import { CareerTrackingCard } from '../CareerTrackingCard';

interface Props {
  application: JobApplication;
  activeResumeData: ResumeData;
  isFrench: boolean;
  appStatus: ApplicationStatus;
  onUpdate: (app: JobApplication) => void;
}

export default function AcceptedCareerPanel({
  application,
  activeResumeData,
  isFrench,
  appStatus,
  onUpdate,
}: Props) {
  return (
    <div data-testid="detail-career-view">
      <CareerTrackingCard
        application={application}
        resumeData={
          application.resumeDataUsed && Object.keys(application.resumeDataUsed).length > 0
            ? application.resumeDataUsed
            : activeResumeData
        }
        isFrench={isFrench}
        onUpdateCareerTracking={(careerTracking) =>
          onUpdate({
            ...application,
            status: appStatus,
            careerTracking,
          })
        }
      />
    </div>
  );
}
