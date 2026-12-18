import { GuestMessage } from '@busypeople/app/pages/guest/message';
import useI18N from '@busypeople/ui/hooks/i18n/use';

/** A link that isn't one, or no longer: also every unknown guest page. */
const InvalidLink = () => {
    const { __ } = useI18N();
    return (
        <GuestMessage
            text={__(
                'Check that you opened the whole link of the email, or ask the person who invited you for a new one.',
            )}
            title={__('This link isn’t valid')}
        />
    );
};

export default InvalidLink;
