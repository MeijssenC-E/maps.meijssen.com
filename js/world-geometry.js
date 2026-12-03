/**
 * Spherical geometry and geodesic distance calculations at world scale
 * for Topografie Trainer (maps.meijssen.com — /wereld & /vlaggen).
 *
 * Uses 3D unit-sphere great-circle arc projection so distances and nearest points
 * are exact across the anti-meridian (±180°), high latitudes, and polar regions.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.WorldGeometry = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const R = 6371.0088; // IUGG WGS84 mean Earth radius in kilometers
  const RAD = Math.PI / 180;
  const DEG = 180 / Math.PI;
  const EPS = 1e-12;

  /**
   * Normalize longitude to [-180, 180].
   */
  function normalizeLon(lon) {
    if (!Number.isFinite(lon)) return 0;
    if (lon === 180 || lon === -180) return lon;
    let n = ((((lon + 180) % 360) + 360) % 360) - 180;
    if (n === -180 && lon > 0) n = 180;
    return n;
  }

  /**
   * Clamp latitude to [-90, 90].
   */
  function clampLat(lat) {
    if (!Number.isFinite(lat)) return 0;
    return Math.max(-90, Math.min(90, lat));
  }

  /**
   * Convert [lon, lat] in degrees to a 3D unit vector [x, y, z].
   */
  function toVec3(point) {
    const lon = normalizeLon(point[0]) * RAD;
    const lat = clampLat(point[1]) * RAD;
    const cosLat = Math.cos(lat);
    return [
      cosLat * Math.cos(lon),
      cosLat * Math.sin(lon),
      Math.sin(lat)
    ];
  }

  /**
   * Convert a 3D vector [x, y, z] back to [lon, lat] in degrees.
   */
  function fromVec3(v) {
    const lon = Math.atan2(v[1], v[0]) * DEG;
    const lat = Math.atan2(v[2], Math.hypot(v[0], v[1])) * DEG;
    return [normalizeLon(lon), clampLat(lat)];
  }

  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  function cross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }

  function vecLen(v) {
    return Math.hypot(v[0], v[1], v[2]);
  }

  /**
   * Numerically stable central angle (radians) between two unit vectors.
   */
  function angularDistance(v1, v2) {
    return Math.atan2(vecLen(cross(v1, v2)), dot(v1, v2));
  }

  /**
   * Standard Haversine distance between two [lon, lat] points in km (antipode-safe).
   */
  function haversineDistance(p1, p2) {
    const lat1 = clampLat(p1[1]) * RAD;
    const lat2 = clampLat(p2[1]) * RAD;
    const dLat = (clampLat(p2[1]) - clampLat(p1[1])) * RAD;
    const dLon = (normalizeLon(p2[0]) - normalizeLon(p1[0])) * RAD;

    const sinHalfLat = Math.sin(dLat / 2);
    const sinHalfLon = Math.sin(dLon / 2);
    const a = Math.min(1, Math.max(0,
      sinHalfLat * sinHalfLat +
      Math.cos(lat1) * Math.cos(lat2) * sinHalfLon * sinHalfLon
    ));
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  /**
   * 2D ray-casting point-in-ring on [lon, lat].
   * Assumes RFC 7946 polygons split at ±180° (standard in Natural Earth datasets).
   */
  function isPointInRing(point, ring) {
    if (!ring || ring.length < 3) return false;
    const px = normalizeLon(point[0]);
    const py = clampLat(point[1]);
    let inside = false;

    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0];
      const yi = ring[i][1];
      const xj = ring[j][0];
      const yj = ring[j][1];

      const intersect = ((yi > py) !== (yj > py)) &&
                        (px < ((xj - xi) * (py - yi)) / (yj - yi) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  /**
   * Checks if [lon, lat] is inside a GeoJSON Polygon (outer ring + optional holes).
   */
  function isPointInPolygon(point, coordinates) {
    if (!coordinates || coordinates.length === 0) return false;
    if (!isPointInRing(point, coordinates[0])) return false;
    for (let k = 1; k < coordinates.length; k++) {
      if (isPointInRing(point, coordinates[k])) return false;
    }
    return true;
  }

  /**
   * Checks if [lon, lat] is inside a GeoJSON Polygon, MultiPolygon, or GeometryCollection.
   */
  function isPointInGeometry(point, geometry) {
    if (!geometry) return false;
    const normPoint = [normalizeLon(point[0]), clampLat(point[1])];
    if (geometry.type === 'Polygon') {
      return isPointInPolygon(normPoint, geometry.coordinates);
    }
    if (geometry.type === 'MultiPolygon') {
      return geometry.coordinates.some(polyCoords => isPointInPolygon(normPoint, polyCoords));
    }
    if (geometry.type === 'GeometryCollection' && Array.isArray(geometry.geometries)) {
      return geometry.geometries.some(g => isPointInGeometry(normPoint, g));
    }
    return false;
  }

  /**
   * Exact spherical projection of point p [lon, lat] onto minor great-circle arc a -> b.
   * Returns { dist: number (km), point: [lon, lat] }.
   */
  function getClosestPointOnArc(p, a, b) {
    const P = toVec3(p);
    const A = toVec3(a);
    const B = toVec3(b);

    const N = cross(A, B);
    const nLen = vecLen(N);

    if (nLen < EPS) {
      // Degenerate or antipodal segment: pick closer endpoint
      const distA = angularDistance(P, A);
      const distB = angularDistance(P, B);
      return distA <= distB
        ? { dist: R * distA, point: [normalizeLon(a[0]), clampLat(a[1])] }
        : { dist: R * distB, point: [normalizeLon(b[0]), clampLat(b[1])] };
    }

    const nHat = [N[0] / nLen, N[1] / nLen, N[2] / nLen];
    const pDotN = dot(P, nHat);
    const Qraw = [
      P[0] - pDotN * nHat[0],
      P[1] - pDotN * nHat[1],
      P[2] - pDotN * nHat[2]
    ];
    const qLen = vecLen(Qraw);

    if (qLen > EPS) {
      const Q = [Qraw[0] / qLen, Qraw[1] / qLen, Qraw[2] / qLen];
      // Check if Q lies on the minor arc between A and B
      const onArcA = dot(cross(A, Q), N) >= -EPS;
      const onArcB = dot(cross(Q, B), N) >= -EPS;
      if (onArcA && onArcB) {
        const theta = angularDistance(P, Q);
        return { dist: R * theta, point: fromVec3(Q) };
      }
    }

    const distA = angularDistance(P, A);
    const distB = angularDistance(P, B);
    return distA <= distB
      ? { dist: R * distA, point: [normalizeLon(a[0]), clampLat(a[1])] }
      : { dist: R * distB, point: [normalizeLon(b[0]), clampLat(b[1])] };
  }

  /**
   * Computes shortest spherical Foutafstand (km) from point [lon, lat] to any GeoJSON geometry.
   * Returns { distanceKm, rawDistanceKm, nearestPoint: [lon, lat], inside: boolean }.
   */
  function getDistanceToGeometry(point, geometry) {
    const normPoint = [normalizeLon(point[0]), clampLat(point[1])];

    if (!geometry) {
      return {
        distanceKm: 0,
        rawDistanceKm: 0,
        nearestPoint: normPoint,
        inside: false
      };
    }

    if (isPointInGeometry(normPoint, geometry)) {
      return {
        distanceKm: 0,
        rawDistanceKm: 0,
        nearestPoint: normPoint,
        inside: true
      };
    }

    let minDistance = Infinity;
    let nearestPoint = null;

    const checkPoint = (coord) => {
      const dist = haversineDistance(normPoint, coord);
      if (dist < minDistance) {
        minDistance = dist;
        nearestPoint = [normalizeLon(coord[0]), clampLat(coord[1])];
      }
    };

    const checkLineCoords = (coords) => {
      if (!coords || coords.length === 0) return;
      if (coords.length === 1) {
        checkPoint(coords[0]);
        return;
      }
      for (let i = 0; i < coords.length - 1; i++) {
        const res = getClosestPointOnArc(normPoint, coords[i], coords[i + 1]);
        if (res.dist < minDistance) {
          minDistance = res.dist;
          nearestPoint = res.point;
        }
      }
    };

    const checkPolygonRings = (rings) => {
      if (!rings || rings.length === 0) return;
      for (let r = 0; r < rings.length; r++) {
        checkLineCoords(rings[r]);
      }
    };

    const inspectGeom = (geom) => {
      if (!geom) return;
      if (geom.type === 'Polygon') {
        checkPolygonRings(geom.coordinates);
      } else if (geom.type === 'MultiPolygon') {
        for (let i = 0; i < geom.coordinates.length; i++) {
          checkPolygonRings(geom.coordinates[i]);
        }
      } else if (geom.type === 'LineString') {
        checkLineCoords(geom.coordinates);
      } else if (geom.type === 'MultiLineString') {
        for (let i = 0; i < geom.coordinates.length; i++) {
          checkLineCoords(geom.coordinates[i]);
        }
      } else if (geom.type === 'Point') {
        checkPoint(geom.coordinates);
      } else if (geom.type === 'MultiPoint') {
        for (let i = 0; i < geom.coordinates.length; i++) {
          checkPoint(geom.coordinates[i]);
        }
      } else if (geom.type === 'GeometryCollection' && Array.isArray(geom.geometries)) {
        for (let i = 0; i < geom.geometries.length; i++) {
          inspectGeom(geom.geometries[i]);
        }
      }
    };

    inspectGeom(geometry);

    if (!Number.isFinite(minDistance)) {
      minDistance = 0;
    }

    return {
      distanceKm: Math.round(minDistance * 10) / 10,
      rawDistanceKm: minDistance,
      nearestPoint: nearestPoint || normPoint,
      inside: false
    };
  }

  /**
   * Builds a GeoJSON MultiLineString Feature along the shortest great-circle arc
   * between p1 [lon, lat] and p2 [lon, lat] using spherical linear interpolation (SLERP).
   * Automatically splits segments crossing the ±180° anti-meridian so 2D Mercator
   * never renders a horizontal line across the map.
   */
  function buildGreatCircleArc(p1, p2, steps) {
    const numSteps = Math.max(2, Number.isFinite(steps) ? Math.floor(steps) : 48);
    const start = [normalizeLon(p1[0]), clampLat(p1[1])];
    const end = [normalizeLon(p2[0]), clampLat(p2[1])];

    const A = toVec3(start);
    const B = toVec3(end);
    const omega = angularDistance(A, B);

    if (omega < 1e-9) {
      return {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'MultiLineString',
          coordinates: [[start, end]]
        }
      };
    }

    const rawPoints = [];
    const sinOmega = Math.sin(omega);

    if (sinOmega < 1e-6) {
      // Nearly antipodal points: construct an orthogonal unit vector to interpolate through
      const ref = Math.abs(A[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      const orthoRaw = cross(A, ref);
      const orthoLen = vecLen(orthoRaw);
      const ortho = [orthoRaw[0] / orthoLen, orthoRaw[1] / orthoLen, orthoRaw[2] / orthoLen];

      for (let i = 0; i <= numSteps; i++) {
        const angle = (i / numSteps) * omega;
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        rawPoints.push(fromVec3([
          c * A[0] + s * ortho[0],
          c * A[1] + s * ortho[1],
          c * A[2] + s * ortho[2]
        ]));
      }
    } else {
      for (let i = 0; i <= numSteps; i++) {
        const t = i / numSteps;
        const w1 = Math.sin((1 - t) * omega) / sinOmega;
        const w2 = Math.sin(t * omega) / sinOmega;
        rawPoints.push(fromVec3([
          w1 * A[0] + w2 * B[0],
          w1 * A[1] + w2 * B[1],
          w1 * A[2] + w2 * B[2]
        ]));
      }
    }

    // Ensure exact endpoints
    rawPoints[0] = start;
    rawPoints[rawPoints.length - 1] = end;

    // Split on ±180° anti-meridian crossings
    const segments = [];
    let currentSegment = [rawPoints[0]];

    for (let i = 1; i < rawPoints.length; i++) {
      const prev = rawPoints[i - 1];
      const curr = rawPoints[i];
      const diff = curr[0] - prev[0];

      if (Math.abs(diff) > 180) {
        if (prev[0] > 0 && curr[0] < 0) {
          // Crossing eastward across +180° -> -180°
          const span = (curr[0] + 360) - prev[0];
          const frac = span > EPS ? (180 - prev[0]) / span : 0.5;
          const crossLat = prev[1] + frac * (curr[1] - prev[1]);
          currentSegment.push([180, crossLat]);
          segments.push(currentSegment);
          currentSegment = [[-180, crossLat], curr];
        } else {
          // Crossing westward across -180° -> +180°
          const span = (prev[0] + 360) - curr[0];
          const frac = span > EPS ? (prev[0] + 180) / span : 0.5;
          const crossLat = prev[1] + frac * (curr[1] - prev[1]);
          currentSegment.push([-180, crossLat]);
          segments.push(currentSegment);
          currentSegment = [[180, crossLat], curr];
        }
      } else {
        currentSegment.push(curr);
      }
    }

    if (currentSegment.length > 0) {
      segments.push(currentSegment);
    }

    return {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'MultiLineString',
        coordinates: segments
      }
    };
  }

  /**
   * Collects all [lon, lat] vertices from a GeoJSON Feature or Geometry.
   */
  function collectCoordinates(featureOrGeom, out) {
    const list = out || [];
    if (!featureOrGeom) return list;
    const geom = featureOrGeom.type === 'Feature' ? featureOrGeom.geometry : featureOrGeom;
    if (!geom) return list;

    if (geom.type === 'Point') {
      list.push(geom.coordinates);
    } else if (geom.type === 'MultiPoint' || geom.type === 'LineString') {
      for (let i = 0; i < geom.coordinates.length; i++) list.push(geom.coordinates[i]);
    } else if (geom.type === 'MultiLineString' || geom.type === 'Polygon') {
      for (let i = 0; i < geom.coordinates.length; i++) {
        const ring = geom.coordinates[i];
        for (let j = 0; j < ring.length; j++) list.push(ring[j]);
      }
    } else if (geom.type === 'MultiPolygon') {
      for (let i = 0; i < geom.coordinates.length; i++) {
        const poly = geom.coordinates[i];
        for (let j = 0; j < poly.length; j++) {
          const ring = poly[j];
          for (let k = 0; k < ring.length; k++) list.push(ring[k]);
        }
      }
    } else if (geom.type === 'GeometryCollection' && Array.isArray(geom.geometries)) {
      for (let i = 0; i < geom.geometries.length; i++) {
        collectCoordinates(geom.geometries[i], list);
      }
    }
    return list;
  }

  /**
   * Computes anti-meridian-aware bounding box for a GeoJSON Feature/Geometry plus optional extra points.
   * Returns { west, south, east, north, center: [lon, lat], lonSpan, latSpan, crossesAntimeridian }.
   * Note: when crossesAntimeridian is true, east may exceed 180 (e.g. [177, 182] for Fiji).
   */
  function getFeatureBounds(featureOrGeom, extraPoints) {
    const coords = collectCoordinates(featureOrGeom, []);
    if (Array.isArray(extraPoints)) {
      for (let i = 0; i < extraPoints.length; i++) {
        if (Array.isArray(extraPoints[i]) && extraPoints[i].length >= 2) {
          coords.push(extraPoints[i]);
        }
      }
    }

    if (coords.length === 0) return null;

    let minLat = 90;
    let maxLat = -90;
    let minLonStd = 180;
    let maxLonStd = -180;
    let minLonShift = 360;
    let maxLonShift = 0;

    for (let i = 0; i < coords.length; i++) {
      const lon = normalizeLon(coords[i][0]);
      const lat = clampLat(coords[i][1]);
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;

      if (lon < minLonStd) minLonStd = lon;
      if (lon > maxLonStd) maxLonStd = lon;

      const lon360 = lon < 0 ? lon + 360 : lon;
      if (lon360 < minLonShift) minLonShift = lon360;
      if (lon360 > maxLonShift) maxLonShift = lon360;
    }

    const spanStd = maxLonStd - minLonStd;
    const spanShift = maxLonShift - minLonShift;
    const useShifted = spanShift < spanStd;

    const west = useShifted ? minLonShift : minLonStd;
    const east = useShifted ? maxLonShift : maxLonStd;
    const lonSpan = useShifted ? spanShift : spanStd;
    const latSpan = maxLat - minLat;
    const centerLon = normalizeLon((west + east) / 2);
    const centerLat = (minLat + maxLat) / 2;

    return {
      west,
      south: minLat,
      east,
      north: maxLat,
      center: [centerLon, centerLat],
      lonSpan,
      latSpan,
      crossesAntimeridian: useShifted
    };
  }

  return {
    R,
    normalizeLon,
    clampLat,
    toVec3,
    fromVec3,
    angularDistance,
    haversineDistance,
    isPointInRing,
    isPointInPolygon,
    isPointInGeometry,
    getClosestPointOnArc,
    getClosestPointOnSegment: getClosestPointOnArc,
    getDistanceToGeometry,
    buildGreatCircleArc,
    getFeatureBounds
  };
}));
