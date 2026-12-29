
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

const ImageViewerContext = createContext(null);

export function useImageViewer() {
    const context = useContext(ImageViewerContext);

    if (!context) {
        throw new Error('useImageViewer must be used inside ImageViewerProvider');
    }

    return context;
}

export function ImageViewerProvider({ children }) {
    const [images, setImages] = useState([]);
    const [activeIndex, setActiveIndex] = useState(0);
    const [zoom, setZoom] = useState(1);
    const [rotation, setRotation] = useState(0);
    const [position, setPosition] = useState({ x: 0, y: 0 });
    const [isDragging, setIsDragging] = useState(false);
    const dragStart = useRef({ x: 0, y: 0 });

    const isOpen = images.length > 0;
    const currentImage = images[activeIndex];

    const openImage = useCallback((imageList, index = 0) => {
        const list = (Array.isArray(imageList) ? imageList : [imageList])
            .filter(Boolean)
            .map((item) => {
                if (typeof item === 'string') {
                    return { src: item, alt: 'Image' };
                }

                return {
                    src: item.src,
                    alt: item.alt || 'Image',
                };
            })
            .filter((item) => item.src);

        if (!list.length) return;

        setImages(list);
        setActiveIndex(Math.max(0, Math.min(index, list.length - 1)));
        setZoom(1);
        setRotation(0);
        setPosition({ x: 0, y: 0 });
    }, []);

    const closeImage = useCallback(() => {
        setImages([]);
        setActiveIndex(0);
        setZoom(1);
        setRotation(0);
    }, []);

    const changeImage = useCallback((direction) => {
        setActiveIndex((current) => {
            const next = current + direction;
            if (next < 0 || next >= images.length) return current;
            return next;
        });

        setZoom(1);
        setRotation(0);
    }, [images.length]);

    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (event) => {
            if (event.key === 'Escape') closeImage();
            if (event.key === 'ArrowLeft') changeImage(-1);
            if (event.key === 'ArrowRight') changeImage(1);
            if (event.key === '+' || event.key === '=') {
                setZoom((value) => Math.min(value + 0.2, 4));
            }
            if (event.key === '-') {
                setZoom((value) => Math.max(value - 0.2, 0.4));
            }
        };

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        window.addEventListener('keydown', handleKeyDown);

        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            document.body.style.overflow = previousOverflow;
        };
    }, [isOpen, closeImage, changeImage]);

    const downloadImage = () => {
        if (!currentImage?.src) return;

        const link = document.createElement('a');
        link.href = currentImage.src;
        link.download = 'SLGT-Image';
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.click();
    };

    return (
        <ImageViewerContext.Provider value={{ openImage }}>
            {children}

            {isOpen && (
                <div
                    style={styles.overlay}
                    onClick={closeImage}
                >
                    <div
                        style={styles.viewer}
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div style={styles.toolbar}>
                            <span style={styles.counter}>
                                {activeIndex + 1} / {images.length}
                            </span>

                            <div style={styles.controls}>
                                <button style={styles.button} onClick={() => setZoom(v => Math.max(0.4, v - 0.2))}>−</button>
                                <span style={styles.zoomText}>{Math.round(zoom * 100)}%</span>
                                <button style={styles.button} onClick={() => setZoom(v => Math.min(4, v + 0.2))}>+</button>

                                <button
                                    style={styles.button}
                                    onClick={() => {
                                        setZoom(1);
                                        setPosition({ x: 0, y: 0 });
                                    }}
                                >
                                    Fit
                                </button>
                                <button style={styles.button} onClick={() => setRotation(v => v - 90)}>↶</button>
                                <button style={styles.button} onClick={() => setRotation(v => v + 90)}>↷</button>
                                <button style={styles.button} onClick={downloadImage}>↓</button>
                                <button style={styles.closeButton} onClick={closeImage}>✕</button>
                            </div>
                        </div>

                        <div
                            style={styles.imageArea}
                            onWheel={(event) => {
                                event.preventDefault();

                                if (event.deltaY < 0) {
                                    // Mouse wheel UP = Zoom In
                                    setZoom((value) => Math.min(4, value + 0.2));
                                } else {
                                    // Mouse wheel DOWN = Zoom Out
                                    setZoom((value) => Math.max(0.4, value - 0.2));
                                }
                            }}
                        >
                            {activeIndex > 0 && (
                                <button
                                    style={{ ...styles.navButton, left: 12 }}
                                    onClick={() => changeImage(-1)}
                                >
                                    ‹
                                </button>
                            )}

                            <img
                                key={currentImage.src}
                                src={currentImage.src}
                                alt={currentImage.alt}
                                draggable="false"
                                onPointerDown={(event) => {
                                    if (zoom <= 1) return;

                                    event.currentTarget.setPointerCapture(event.pointerId);

                                    dragStart.current = {
                                        mouseX: event.clientX,
                                        mouseY: event.clientY,
                                        imageX: position.x,
                                        imageY: position.y,
                                    };

                                    setIsDragging(true);
                                }}
                                onPointerMove={(event) => {
                                    if (!isDragging) return;

                                    setPosition({
                                        x: dragStart.current.imageX + event.clientX - dragStart.current.mouseX,
                                        y: dragStart.current.imageY + event.clientY - dragStart.current.mouseY,
                                    });
                                }}
                                onPointerUp={() => setIsDragging(false)}
                                onPointerCancel={() => setIsDragging(false)}
                                style={{
                                    ...styles.image,
                                    transform: `translate(${position.x}px, ${position.y}px) scale(${zoom}) rotate(${rotation}deg)`,
                                    cursor: zoom > 1 ? (isDragging ? 'grabbing' : 'grab') : 'zoom-in',
                                    touchAction: 'none',
                                }}
                            />

                            {activeIndex < images.length - 1 && (
                                <button
                                    style={{ ...styles.navButton, right: 12 }}
                                    onClick={() => changeImage(1)}
                                >
                                    ›
                                </button>
                            )}
                        </div>

                        <div style={styles.footer}>
                            Scroll page is disabled while viewer is open. Use + / − to zoom.
                        </div>
                    </div>
                </div>
            )}
        </ImageViewerContext.Provider>
    );
}

const styles = {
    overlay: {
        position: 'fixed',
        inset: 0,
        zIndex: 100000,
        background: 'rgba(0,0,0,0.94)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 12,
    },
    viewer: {
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        color: '#fff',
        minHeight: 0,
    },
    toolbar: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        flexWrap: 'wrap',
        padding: '8px 4px 14px',
        borderBottom: '1px solid #444',
    },
    counter: {
        fontSize: 14,
        color: '#ddd',
    },
    controls: {
        display: 'flex',
        alignItems: 'center',
        gap: 7,
        flexWrap: 'wrap',
    },
    button: {
        background: '#292929',
        color: '#fff',
        border: '1px solid #555',
        borderRadius: 7,
        padding: '9px 13px',
        cursor: 'pointer',
        fontSize: 15,
    },
    closeButton: {
        background: '#dc2626',
        color: '#fff',
        border: 0,
        borderRadius: 7,
        padding: '9px 14px',
        cursor: 'pointer',
        fontSize: 16,
    },
    zoomText: {
        minWidth: 48,
        textAlign: 'center',
        fontSize: 13,
    },
    imageArea: {
        flex: 1,
        minHeight: 0,
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    image: {
        maxWidth: '85%',
        maxHeight: '85%',
        objectFit: 'contain',
        transition: 'transform 0.2s ease',
        userSelect: 'none',
    },
    navButton: {
        position: 'absolute',
        top: '50%',
        transform: 'translateY(-50%)',
        zIndex: 2,
        background: 'rgba(50,50,50,0.85)',
        color: '#fff',
        border: '1px solid #777',
        borderRadius: '50%',
        width: 46,
        height: 46,
        fontSize: 30,
        cursor: 'pointer',
    },
    footer: {
        textAlign: 'center',
        padding: 10,
        color: '#aaa',
        fontSize: 12,
        borderTop: '1px solid #444',
    },
};
