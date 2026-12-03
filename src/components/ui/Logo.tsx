const INK = '#111111';
const LIME = '#CDFF5D';

const CURVE = 'M 38 9 C 26 9 10 9 10 17 C 10 24 38 24 38 31 C 38 39 24 39 9 39';
const HEAD_END = '37,2 45,9 37,16';
const HEAD_START = '11,32 3,39 11,46';

export default function Logo({ size = 28 }: { size?: number }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="-2 -2 52 52"
            xmlns="http://www.w3.org/2000/svg"
            role="img"
            aria-label="SwapSociety logo"
        >
            {/* Ink underlay keeps the lime readable on light backgrounds */}
            <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
                <path d={CURVE} strokeWidth="8.5" fill="none" />
                <polygon points={HEAD_END} strokeWidth="7" fill={INK} />
                <polygon points={HEAD_START} strokeWidth="7" fill={INK} />
            </g>
            <g stroke={LIME} strokeLinecap="round" strokeLinejoin="round">
                <path d={CURVE} strokeWidth="5" fill="none" />
                <polygon points={HEAD_END} strokeWidth="3.5" fill={LIME} />
                <polygon points={HEAD_START} strokeWidth="3.5" fill={LIME} />
            </g>
        </svg>
    );
}
