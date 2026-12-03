'use client';

import { useRouter } from 'next/navigation';
import SellingForm from '@/components/marketplace/SellingForm';
import styles from './page.module.css';

export default function CreateListingPage() {
    const router = useRouter();

    const handleSuccess = (newId: string) => {
        router.push(`/?created=${newId}#marketplace`);
    };

    return (
        <div className={styles.page}>
            <div className="container">
                <SellingForm
                    onSuccess={handleSuccess}
                    onCancel={() => router.push('/#marketplace')}
                />
            </div>
        </div>
    );
}
