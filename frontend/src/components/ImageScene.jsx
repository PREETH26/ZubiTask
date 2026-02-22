import { UIEffect } from './UIEffect'
import oceanImage from '../assets/ocean.svg'

export function ImageScene({ isActive, isCelebrating, celebrationMessage }) {
    return (
        <div className={`image-scene ${isCelebrating ? 'image-scene--celebrating' : ''}`}>
            <img
                className="image-scene__ocean-image"
                src={oceanImage}
                alt="A colorful underwater ocean scene with happy fish, coral reefs, a friendly octopus, and glowing jellyfish"
            />
            <div className="image-scene__overlay" />

            {isActive && (
                <div className="image-scene__badge">
                    <div className="image-scene__badge-dot" />
                    LIVE SESSION
                </div>
            )}

            <UIEffect isActive={isCelebrating} message={celebrationMessage} />
        </div>
    )
}
