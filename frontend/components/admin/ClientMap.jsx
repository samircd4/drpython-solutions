'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { ComposableMap, ZoomableGroup, Geographies, Geography, Marker } from 'react-simple-maps';
import { Globe2 } from 'lucide-react';
import { getFullAvatarUrl } from '@/lib/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const geoUrl = 'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json';

/** World map of clients (`stats.map_data`). Countries with clients are teal; markers show each client. */
const ClientMap = ({ data: clients = [] }) => {
    const [tooltipData, setTooltipData] = useState(null);
    // mousePos is relative to the outer container div
    const [mousePos, setMousePos] = useState({ x: 0, y: 0, w: 800, h: 580 });
    const [hoveredClientId, setHoveredClientId] = useState(null);
    const [position, setPosition] = useState({ coordinates: [0, 0], zoom: 1 });
    const containerRef = useRef(null);
    // Ref copy of position so filterZoomEvent closure is never stale
    const positionRef = useRef(position);
    useEffect(() => {
        positionRef.current = position;
    }, [position]);

    const clientDataByCountry = clients.reduce((acc, client) => {
        if (!acc[client.country]) acc[client.country] = [];
        acc[client.country].push(client);
        return acc;
    }, {});

    const handleMoveEnd = (newPosition) => {
        if (newPosition.zoom <= 1) {
            setPosition({ coordinates: [0, 0], zoom: 1 });
        } else {
            setPosition(newPosition);
        }
    };

    // Track cursor position relative to container for custom tooltip placement
    const handleMouseMove = useCallback((e) => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect) {
            // Container size is read here (not during render) for the tooltip edge flip.
            setMousePos({ x: e.clientX - rect.left, y: e.clientY - rect.top, w: rect.width, h: rect.height });
        }
    }, []);

    // ─── FIX 2: inverse scale so markers stay the same pixel size at every zoom level
    const markerScale = 1 / position.zoom;

    return (
        <Card className="gap-4">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Globe2 className="size-4 text-primary" aria-hidden />
                    Clients worldwide
                </CardTitle>
                <CardDescription>
                    {clients.length
                        ? `${clients.length} client${clients.length === 1 ? '' : 's'} in ${Object.keys(clientDataByCountry).length} countr${Object.keys(clientDataByCountry).length === 1 ? 'y' : 'ies'}. Scroll to zoom, drag to pan.`
                        : 'No clients yet. They appear here by the country on their profile.'}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <div
                    ref={containerRef}
                    className="relative w-full overflow-hidden rounded-md border border-border bg-background"
                    onMouseMove={handleMouseMove}
                >
                    <div className="w-full">
                        {/* Zoom hint badge */}
                        {position.zoom > 1 && (
                            <div className="pointer-events-none absolute top-2 left-2 z-10 rounded border border-border bg-card px-2 py-1 text-xs text-muted-foreground select-none">
                                Zoom {position.zoom.toFixed(1)}×, drag to look around
                            </div>
                        )}

                        <ComposableMap
                            width={800}
                            height={330}
                            projection="geoEqualEarth"
                            projectionConfig={{ scale: 124 }}
                            className="w-full select-none"
                            style={{ display: 'block' }}
                        >
                            <defs>
                                <clipPath id="avatar-clip">
                                    <circle cx="0" cy="0" r="6" />
                                </clipPath>
                            </defs>

                            <ZoomableGroup
                                zoom={position.zoom}
                                center={position.coordinates}
                                minZoom={1}
                                maxZoom={6}
                                onMoveEnd={handleMoveEnd}
                                // filterZoomEvent is passed straight to d3-zoom's .filter().
                                // Blocking 'mousedown' prevents drag (pan) initiation while
                                // leaving wheel events alone so scroll-to-zoom still works.
                                filterZoomEvent={(evt) => {
                                    if (evt.type === 'mousedown' && positionRef.current.zoom <= 1) return false;
                                    return !evt.button;
                                }}
                            >
                                {/* ── LAYER 1: Countries ── */}
                                {/* pointer-events disabled while a client is hovered so the country
                            onMouseEnter can never fire through the avatar hitbox            */}
                                <g style={{ pointerEvents: hoveredClientId ? 'none' : 'auto' }}>
                                    <Geographies geography={geoUrl}>
                                        {({ geographies }) =>
                                            geographies.map((geo) => {
                                                const countryName = geo.properties.name;
                                                const countryClients =
                                                    clientDataByCountry[countryName] ||
                                                    (countryName === 'United States of America'
                                                        ? clientDataByCountry['United States']
                                                        : null);
                                                const hasWorked = !!countryClients;

                                                return (
                                                    <Geography
                                                        key={geo.rsmKey}
                                                        geography={geo}
                                                        onMouseEnter={() => {
                                                            // Guard: never show country tooltip when a client is active
                                                            if (hoveredClientId) return;
                                                            setTooltipData({
                                                                type: 'country',
                                                                name:
                                                                    countryName === 'United States of America'
                                                                        ? 'United States'
                                                                        : countryName,
                                                                hasWorked,
                                                                clients: countryClients || [],
                                                            });
                                                        }}
                                                        onMouseLeave={() => {
                                                            if (!hoveredClientId) setTooltipData(null);
                                                        }}
                                                        style={{
                                                            default: {
                                                                fill: hasWorked ? 'var(--chart-1)' : 'var(--muted)',
                                                                stroke: 'var(--background)',
                                                                strokeWidth: 0.5,
                                                                outline: 'none',
                                                                transition: 'fill 150ms ease',
                                                            },
                                                            hover: {
                                                                fill: hasWorked ? 'var(--primary)' : 'var(--accent)',
                                                                stroke: 'var(--background)',
                                                                strokeWidth: 0.7,
                                                                outline: 'none',
                                                                cursor: position.zoom > 1 ? 'move' : 'pointer',
                                                            },
                                                            pressed: {
                                                                fill: 'var(--chart-1)',
                                                                outline: 'none',
                                                            },
                                                        }}
                                                    />
                                                );
                                            })
                                        }
                                    </Geographies>
                                </g>

                                {/* ── LAYER 2: Client markers ── */}
                                <g style={{ pointerEvents: 'auto' }}>
                                    {clients.map((client) => (
                                        <Marker key={client.id} coordinates={client.coordinates}>
                                            {/*
                                             * FIX 2 — counter-scale the inner group by 1/zoom.
                                             * ZoomableGroup applies a CSS/SVG scale of `zoom` to everything
                                             * inside it; multiplying by the inverse keeps visual size constant.
                                             */}
                                            <g
                                                transform={`scale(${markerScale})`}
                                                className="cursor-pointer"
                                                onMouseEnter={(e) => {
                                                    e.stopPropagation();
                                                    setHoveredClientId(client.id);
                                                    setTooltipData({ type: 'client', client });
                                                }}
                                                onMouseLeave={(e) => {
                                                    e.stopPropagation();
                                                    setHoveredClientId(null);
                                                    setTooltipData(null);
                                                }}
                                            >
                                                {/* Pulse ring — non-interactive */}
                                                <circle
                                                    r={8}
                                                    className="pointer-events-none fill-primary/20 motion-safe:animate-ping"
                                                />
                                                {/* Solid backing disc */}
                                                <circle
                                                    r={7}
                                                    className="pointer-events-none fill-primary stroke-background stroke-1"
                                                />
                                                {/* Avatar image */}
                                                <image
                                                    href={getFullAvatarUrl(client.avatar)}
                                                    x="-6"
                                                    y="-6"
                                                    height="12"
                                                    width="12"
                                                    clipPath="url(#avatar-clip)"
                                                    className="pointer-events-none"
                                                    priority
                                                />
                                                {/* Enlarged transparent hitbox for easier targeting */}
                                                <circle r={12} fill="transparent" />
                                            </g>
                                        </Marker>
                                    ))}
                                </g>
                            </ZoomableGroup>
                        </ComposableMap>
                    </div>

                    {/* ──────────────────────────────────────────────────────────────────
                     * FIX 1 — Custom mouse-following tooltip rendered in the outer
                     * container.  ReactTooltip cannot anchor to SVG Marker nodes so the
                     * client card never appeared; this implementation is framework-free
                     * and has zero dependency on data-tooltip-id attributes.
                     * ────────────────────────────────────────────────────────────────── */}
                    {tooltipData &&
                        (() => {
                            // Offset so the card doesn't sit under the cursor
                            const OFFSET_X = 14;
                            const OFFSET_Y = 14;
                            const containerW = mousePos.w;
                            const containerH = mousePos.h;

                            // Approximate card dimensions to flip when near an edge
                            const cardW = tooltipData.type === 'client' ? 200 : 180;
                            const cardH = tooltipData.type === 'client' ? 160 : 90;

                            const flipX = mousePos.x + OFFSET_X + cardW > containerW;
                            const flipY = mousePos.y + OFFSET_Y + cardH > containerH;

                            const left = flipX ? mousePos.x - cardW - OFFSET_X : mousePos.x + OFFSET_X;
                            const top = flipY ? mousePos.y - cardH - OFFSET_Y : mousePos.y + OFFSET_Y;

                            return (
                                <div
                                    className="pointer-events-none absolute z-50"
                                    style={{ left, top, transition: 'left 40ms linear, top 40ms linear' }}
                                >
                                    {/* ── Client card ── */}
                                    {tooltipData.type === 'client' && (
                                        <div className="flex min-w-48 flex-col items-center rounded-md border border-border bg-popover p-3 text-popover-foreground shadow-md">
                                            {/* eslint-disable-next-line @next/next/no-img-element -- avatar from the API host */}
                                            <img
                                                src={getFullAvatarUrl(tooltipData.client.avatar)}
                                                className="mb-2 size-10 rounded-full object-cover"
                                                alt=""
                                            />
                                            <p className="text-center text-sm font-medium leading-tight">
                                                {tooltipData.client.name}
                                            </p>
                                            <p className="mb-2 max-w-40 truncate text-xs text-muted-foreground">
                                                {tooltipData.client.email}
                                            </p>
                                            <dl className="w-full space-y-0.5 rounded border border-border p-2 text-xs">
                                                <div className="flex justify-between gap-3">
                                                    <dt className="text-muted-foreground">Country</dt>
                                                    <dd>{tooltipData.client.country}</dd>
                                                </div>
                                                <div className="flex justify-between gap-3">
                                                    <dt className="text-muted-foreground">Projects</dt>
                                                    <dd className="tabular-nums">{tooltipData.client.projectsCount}</dd>
                                                </div>
                                                <div className="flex justify-between gap-3">
                                                    <dt className="text-muted-foreground">Paid</dt>
                                                    <dd className="tabular-nums">
                                                        $
                                                        {Number(
                                                            tooltipData.client.investedAmount || 0,
                                                        ).toLocaleString()}
                                                    </dd>
                                                </div>
                                            </dl>
                                        </div>
                                    )}

                                    {tooltipData.type === 'country' &&
                                        !hoveredClientId &&
                                        (tooltipData.hasWorked ? (
                                            <div className="min-w-44 rounded-md border border-border bg-popover p-3 text-xs text-popover-foreground shadow-md">
                                                <p className="mb-1.5 border-b border-border pb-1 text-sm font-medium">
                                                    {tooltipData.name}
                                                </p>
                                                <dl className="space-y-0.5">
                                                    <div className="flex justify-between gap-3">
                                                        <dt className="text-muted-foreground">Clients</dt>
                                                        <dd className="tabular-nums">{tooltipData.clients.length}</dd>
                                                    </div>
                                                    <div className="flex justify-between gap-3">
                                                        <dt className="text-muted-foreground">Projects</dt>
                                                        <dd className="tabular-nums">
                                                            {tooltipData.clients.reduce(
                                                                (s, c) => s + c.projectsCount,
                                                                0,
                                                            )}
                                                        </dd>
                                                    </div>
                                                    <div className="flex justify-between gap-3">
                                                        <dt className="text-muted-foreground">Paid</dt>
                                                        <dd className="tabular-nums">
                                                            $
                                                            {tooltipData.clients
                                                                .reduce((s, c) => s + Number(c.investedAmount || 0), 0)
                                                                .toLocaleString()}
                                                        </dd>
                                                    </div>
                                                </dl>
                                            </div>
                                        ) : (
                                            <div className="rounded-md border border-border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md">
                                                {tooltipData.name}
                                            </div>
                                        ))}
                                </div>
                            );
                        })()}
                </div>
            </CardContent>
        </Card>
    );
};

export default ClientMap;
