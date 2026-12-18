import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import BPLogo from '@busypeople/ui/components/bp-logo';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

const Loading = () => {
    const { __ } = useI18N();
    return (
        <div className={cn('flex', 'flex-col', 'items-center')}>
            {/* The logo spins past its own bounds, so leave room around it */}
            <BPLogo animate className={cn('my-[15%]', 'w-2/3')} duration={2} />
            <Alert>
                <AlertDescription
                    className={cn('justify-items-center', 'text-center')}
                >
                    {__('Application is loading ...')}
                </AlertDescription>
            </Alert>
        </div>
    );
};

export default Loading;
