/**
 * NavMesh + A* + Funnel (String Pulling) pathfinder for a 2D horizontal walkable polygon (XZ plane).
 */

const EPS = 1e-5;

/**
 * Signed 2D area * 2 of triangle (a, b, c) in the XZ plane.
 * Positive when (a -> b -> c) winds counter-clockwise in (x, z).
 */
export function triArea2( a, b, c ) {

	return ( b.x - a.x ) * ( c.z - a.z ) - ( b.z - a.z ) * ( c.x - a.x );

}

function dist2D( a, b ) {

	return Math.hypot( b.x - a.x, b.z - a.z );

}

function distSq2D( a, b ) {

	const dx = b.x - a.x;
	const dz = b.z - a.z;
	return dx * dx + dz * dz;

}

function pointsEqual2D( a, b, eps = 1e-4 ) {

	return Math.abs( a.x - b.x ) <= eps && Math.abs( a.z - b.z ) <= eps;

}

function signedDistToEdge2D( a, b, p ) {

	const len = Math.hypot( b.x - a.x, b.z - a.z );
	if ( len < 1e-8 ) return 0;
	return triArea2( a, b, p ) / len;

}

function pointInTriangle2D( x, z, a, b, c, tolerance = 1e-4 ) {

	const p = { x, z };
	const d0 = signedDistToEdge2D( a, b, p );
	const d1 = signedDistToEdge2D( b, c, p );
	const d2 = signedDistToEdge2D( c, a, p );

	const allPos = d0 >= - tolerance && d1 >= - tolerance && d2 >= - tolerance;
	const allNeg = d0 <= tolerance && d1 <= tolerance && d2 <= tolerance;
	return allPos || allNeg;

}

function closestPointOnSegment2D( px, pz, ax, az, bx, bz ) {

	const abx = bx - ax;
	const abz = bz - az;
	const abLenSq = abx * abx + abz * abz;
	if ( abLenSq < 1e-10 ) return { x: ax, z: az };

	const t = Math.max( 0, Math.min( 1, ( ( px - ax ) * abx + ( pz - az ) * abz ) / abLenSq ) );
	return { x: ax + abx * t, z: az + abz * t };

}

function closestPointOnTriangle2D( px, pz, a, b, c ) {

	if ( pointInTriangle2D( px, pz, a, b, c, 1e-4 ) ) {

		return { x: px, z: pz, distSq: 0 };

	}

	const candidates = [
		closestPointOnSegment2D( px, pz, a.x, a.z, b.x, b.z ),
		closestPointOnSegment2D( px, pz, b.x, b.z, c.x, c.z ),
		closestPointOnSegment2D( px, pz, c.x, c.z, a.x, a.z ),
	];

	let best = candidates[ 0 ];
	let bestDistSq = distSq2D( { x: px, z: pz }, best );

	for ( let i = 1; i < candidates.length; i ++ ) {

		const dSq = distSq2D( { x: px, z: pz }, candidates[ i ] );
		if ( dSq < bestDistSq ) {

			bestDistSq = dSq;
			best = candidates[ i ];

		}

	}

	return { x: best.x, z: best.z, distSq: bestDistSq };

}

function closestPointsBetweenSegments2D( a1, b1, a2, b2 ) {

	if ( segmentsProperlyIntersect2D( a1, b1, a2, b2 ) ) {

		const mid = {
			x: ( a1.x + b1.x + a2.x + b2.x ) * 0.25,
			z: ( a1.z + b1.z + a2.z + b2.z ) * 0.25,
		};
		return { p1: mid, p2: mid, distSq: 0 };

	}

	const c1FromA2 = closestPointOnSegment2D( a2.x, a2.z, a1.x, a1.z, b1.x, b1.z );
	const c1FromB2 = closestPointOnSegment2D( b2.x, b2.z, a1.x, a1.z, b1.x, b1.z );
	const c2FromA1 = closestPointOnSegment2D( a1.x, a1.z, a2.x, a2.z, b2.x, b2.z );
	const c2FromB1 = closestPointOnSegment2D( b1.x, b1.z, a2.x, a2.z, b2.x, b2.z );

	const pairs = [
		{ p1: a1, p2: c2FromA1, distSq: distSq2D( a1, c2FromA1 ) },
		{ p1: b1, p2: c2FromB1, distSq: distSq2D( b1, c2FromB1 ) },
		{ p1: c1FromA2, p2: a2, distSq: distSq2D( c1FromA2, a2 ) },
		{ p1: c1FromB2, p2: b2, distSq: distSq2D( c1FromB2, b2 ) },
	];

	let best = pairs[ 0 ];
	for ( let i = 1; i < pairs.length; i ++ ) {

		if ( pairs[ i ].distSq < best.distSq ) {

			best = pairs[ i ];

		}

	}

	return best;

}

function getEdgeOutwardNormal2D( edge, triCentroid ) {

	const dx = edge.b.x - edge.a.x;
	const dz = edge.b.z - edge.a.z;
	const len = Math.hypot( dx, dz );
	if ( len < 1e-6 ) return null;

	let nx = - dz / len;
	let nz = dx / len;
	const midX = ( edge.a.x + edge.b.x ) * 0.5;
	const midZ = ( edge.a.z + edge.b.z ) * 0.5;

	if ( nx * ( midX - triCentroid.x ) + nz * ( midZ - triCentroid.z ) < 0 ) {

		nx = - nx;
		nz = - nz;

	}

	return { x: nx, z: nz };

}

function computeBridgePortal( e1, e2, t1, t2 ) {

	const dx1 = e1.b.x - e1.a.x;
	const dz1 = e1.b.z - e1.a.z;
	const len1 = Math.hypot( dx1, dz1 );

	const dx2 = e2.b.x - e2.a.x;
	const dz2 = e2.b.z - e2.a.z;
	const len2 = Math.hypot( dx2, dz2 );

	if ( len1 < 1e-4 || len2 < 1e-4 ) return null;

	// Exige normais externas opostas (as duas bordas se enfrentando através da fresta)
	const n1 = getEdgeOutwardNormal2D( e1, t1.centroid );
	const n2 = getEdgeOutwardNormal2D( e2, t2.centroid );
	if ( ! n1 || ! n2 || ( n1.x * n2.x + n1.z * n2.z ) > - 0.35 ) return null;

	const u1x = dx1 / len1;
	const u1z = dz1 / len1;

	const projA = ( e2.a.x - e1.a.x ) * u1x + ( e2.a.z - e1.a.z ) * u1z;
	const projB = ( e2.b.x - e1.a.x ) * u1x + ( e2.b.z - e1.a.z ) * u1z;
	const tMin = Math.max( 0, Math.min( projA, projB ) );
	const tMax = Math.min( len1, Math.max( projA, projB ) );
	const overlapLen = tMax - tMin;

	// Exige sobreposição real entre as bordas para não criar pontes pontuais nas pontas
	if ( overlapLen < 2.0 ) return null;

	const p1A = { x: e1.a.x + u1x * tMin, z: e1.a.z + u1z * tMin };
	const p1B = { x: e1.a.x + u1x * tMax, z: e1.a.z + u1z * tMax };
	const p2A = closestPointOnSegment2D( p1A.x, p1A.z, e2.a.x, e2.a.z, e2.b.x, e2.b.z );
	const p2B = closestPointOnSegment2D( p1B.x, p1B.z, e2.a.x, e2.a.z, e2.b.x, e2.b.z );

	return {
		qA: { x: ( p1A.x + p2A.x ) * 0.5, z: ( p1A.z + p2A.z ) * 0.5 },
		qB: { x: ( p1B.x + p2B.x ) * 0.5, z: ( p1B.z + p2B.z ) * 0.5 },
	};

}

function segmentsProperlyIntersect2D( a, b, c, d ) {

	const d1 = triArea2( c, d, a );
	const d2 = triArea2( c, d, b );
	const d3 = triArea2( a, b, c );
	const d4 = triArea2( a, b, d );

	if ( ( ( d1 > EPS && d2 < - EPS ) || ( d1 < - EPS && d2 > EPS ) ) &&
		( ( d3 > EPS && d4 < - EPS ) || ( d3 < - EPS && d4 > EPS ) ) ) {

		return true;

	}

	return false;

}

/**
 * Builds a NavMesh from Three.js BufferGeometry raw position and index arrays.
 *
 * @param {ArrayLike<number>} positions Flat [x, y, z, ...] vertex coordinates in world space.
 * @param {ArrayLike<number>|null} indices Flat triangle indices, or null for non-indexed geometry.
 * @param {number} [floorY=0] Horizontal plane Y coordinate.
 * @returns {object} NavMesh structure with vertices, triangles, faceToTri map, and boundaryEdges.
 */
export function buildNavMeshFromGeometryData( positions, indices, floorY = 0, options = {} ) {

	const { maxGapDistance = 24 } = options;

	const vertices = [];
	const vertexKeyToId = new Map();
	const rawVertexCount = Math.floor( ( positions ? positions.length : 0 ) / 3 );
	const rawToCanon = new Int32Array( rawVertexCount );

	for ( let i = 0; i < rawVertexCount; i ++ ) {

		const x = positions[ i * 3 ];
		const y = positions[ i * 3 + 1 ];
		const z = positions[ i * 3 + 2 ];
		const key = `${ Math.round( x * 1e4 ) }_${ Math.round( z * 1e4 ) }`;

		let canonId = vertexKeyToId.get( key );
		if ( canonId === undefined ) {

			canonId = vertices.length;
			vertices.push( { x, y, z } );
			vertexKeyToId.set( key, canonId );

		}

		rawToCanon[ i ] = canonId;

	}

	const triCount = indices ? Math.floor( indices.length / 3 ) : Math.floor( rawVertexCount / 3 );
	const triangles = [];
	const faceToTri = new Map();
	const edgeMap = new Map();

	for ( let f = 0; f < triCount; f ++ ) {

		const r0 = indices ? indices[ f * 3 ] : f * 3;
		const r1 = indices ? indices[ f * 3 + 1 ] : f * 3 + 1;
		const r2 = indices ? indices[ f * 3 + 2 ] : f * 3 + 2;

		const c0 = rawToCanon[ r0 ];
		const c1 = rawToCanon[ r1 ];
		const c2 = rawToCanon[ r2 ];

		if ( c0 === c1 || c1 === c2 || c0 === c2 ) continue;

		const v0 = vertices[ c0 ];
		const v1 = vertices[ c1 ];
		const v2 = vertices[ c2 ];

		if ( Math.abs( triArea2( v0, v1, v2 ) ) < 1e-4 ) continue;

		const triId = triangles.length;
		const centroid = {
			x: ( v0.x + v1.x + v2.x ) / 3,
			z: ( v0.z + v1.z + v2.z ) / 3,
		};

		const tri = {
			id: triId,
			faceIndex: f,
			v: [ c0, c1, c2 ],
			centroid,
			neighbors: [],
		};

		triangles.push( tri );
		faceToTri.set( f, triId );

		const edges = [
			[ c0, c1 ],
			[ c1, c2 ],
			[ c2, c0 ],
		];

		for ( let e = 0; e < 3; e ++ ) {

			const u = edges[ e ][ 0 ];
			const v = edges[ e ][ 1 ];
			const a = Math.min( u, v );
			const b = Math.max( u, v );
			const key = `${ a }_${ b }`;
			let list = edgeMap.get( key );
			if ( ! list ) {

				list = [];
				edgeMap.set( key, list );

			}
			list.push( { triId, a, b } );

		}

	}

	const boundaryEdges = [];

	for ( const list of edgeMap.values() ) {

		if ( list.length === 1 ) {

			const { triId, a, b } = list[ 0 ];
			boundaryEdges.push( { triId, a: vertices[ a ], b: vertices[ b ] } );
			continue;

		}

		for ( let i = 0; i < list.length; i ++ ) {

			for ( let j = i + 1; j < list.length; j ++ ) {

				const t1 = triangles[ list[ i ].triId ];
				const t2 = triangles[ list[ j ].triId ];
				const va = vertices[ list[ i ].a ];
				const vb = vertices[ list[ i ].b ];

				if ( triArea2( t1.centroid, va, vb ) > 0 ) {

					t1.neighbors.push( { neighborId: t2.id, left: va, right: vb } );

				} else {

					t1.neighbors.push( { neighborId: t2.id, left: vb, right: va } );

				}

				if ( triArea2( t2.centroid, va, vb ) > 0 ) {

					t2.neighbors.push( { neighborId: t1.id, left: va, right: vb } );

				} else {

					t2.neighbors.push( { neighborId: t1.id, left: vb, right: va } );

				}

			}

		}

	}

	const bridges = [];

	if ( maxGapDistance > 0 && boundaryEdges.length > 1 ) {

		const maxGapSq = maxGapDistance * maxGapDistance;
		for ( let i = 0; i < boundaryEdges.length; i ++ ) {

			const e1 = boundaryEdges[ i ];
			for ( let j = i + 1; j < boundaryEdges.length; j ++ ) {

				const e2 = boundaryEdges[ j ];
				if ( e1.triId === e2.triId ) continue;

				const t1 = triangles[ e1.triId ];
				const t2 = triangles[ e2.triId ];
				if ( t1.neighbors.some( ( n ) => n.neighborId === t2.id ) ) continue;

				const closest = closestPointsBetweenSegments2D( e1.a, e1.b, e2.a, e2.b );
				if ( closest.distSq > maxGapSq ) continue;

				const portal = computeBridgePortal( e1, e2, t1, t2 );
				if ( ! portal ) continue;

				const { qA, qB } = portal;
				bridges.push( { left: qA, right: qB } );

				if ( triArea2( t1.centroid, qA, qB ) >= 0 ) {

					t1.neighbors.push( { neighborId: t2.id, left: qA, right: qB, isBridge: true } );

				} else {

					t1.neighbors.push( { neighborId: t2.id, left: qB, right: qA, isBridge: true } );

				}

				if ( triArea2( t2.centroid, qA, qB ) >= 0 ) {

					t2.neighbors.push( { neighborId: t1.id, left: qA, right: qB, isBridge: true } );

				} else {

					t2.neighbors.push( { neighborId: t1.id, left: qB, right: qA, isBridge: true } );

				}

			}

		}

	}

	return {
		floorY,
		maxGapDistance,
		vertices,
		triangles,
		faceToTri,
		boundaryEdges,
		bridges,
	};

}

/**
 * Finds the NavMesh triangle containing (x, z) in the horizontal plane.
 */
export function findTriangleAtXZ( navMesh, x, z, tolerance = 1e-4 ) {

	if ( ! navMesh || ! navMesh.triangles || navMesh.triangles.length === 0 ) return null;

	const { vertices, triangles } = navMesh;
	for ( let i = 0; i < triangles.length; i ++ ) {

		const tri = triangles[ i ];
		const va = vertices[ tri.v[ 0 ] ];
		const vb = vertices[ tri.v[ 1 ] ];
		const vc = vertices[ tri.v[ 2 ] ];

		if ( pointInTriangle2D( x, z, va, vb, vc, tolerance ) ) {

			return tri;

		}

	}

	return null;

}

/**
 * Finds the closest point on the NavMesh to (x, z).
 */
export function findNearestPointOnNavMesh( navMesh, x, z ) {

	if ( ! navMesh || ! navMesh.triangles || navMesh.triangles.length === 0 ) return null;

	const insideTri = findTriangleAtXZ( navMesh, x, z, 1e-3 );
	if ( insideTri ) {

		return { tri: insideTri, x, z, distSq: 0 };

	}

	const { vertices, triangles } = navMesh;
	let bestTri = null;
	let bestX = x;
	let bestZ = z;
	let bestDistSq = Infinity;

	for ( let i = 0; i < triangles.length; i ++ ) {

		const tri = triangles[ i ];
		const res = closestPointOnTriangle2D(
			x,
			z,
			vertices[ tri.v[ 0 ] ],
			vertices[ tri.v[ 1 ] ],
			vertices[ tri.v[ 2 ] ]
		);

		if ( res.distSq < bestDistSq ) {

			bestDistSq = res.distSq;
			bestTri = tri;
			bestX = res.x;
			bestZ = res.z;

		}

	}

	if ( ! bestTri ) return null;
	return { tri: bestTri, x: bestX, z: bestZ, distSq: bestDistSq };

}

/**
 * Checks if segment (a -> b) stays inside the walkable NavMesh.
 */
export function isSegmentInsideNavMesh( navMesh, a, b ) {

	if ( ! navMesh || navMesh.triangles.length === 0 ) return false;

	const midX = ( a.x + b.x ) * 0.5;
	const midZ = ( a.z + b.z ) * 0.5;
	if ( ! findTriangleAtXZ( navMesh, midX, midZ, 1e-3 ) ) return false;

	for ( const edge of navMesh.boundaryEdges ) {

		if ( segmentsProperlyIntersect2D( a, b, edge.a, edge.b ) ) {

			return false;

		}

	}

	// Sample a couple of intermediate points to catch grazing exits through concave vertices
	for ( const t of [ 0.25, 0.75 ] ) {

		const sx = a.x + ( b.x - a.x ) * t;
		const sz = a.z + ( b.z - a.z ) * t;
		if ( ! findTriangleAtXZ( navMesh, sx, sz, 1e-3 ) ) return false;

	}

	return true;

}

function findTriangleChannelAStar( navMesh, startTriId, goalTriId, startPt, goalPt ) {

	const { triangles } = navMesh;
	const n = triangles.length;
	const gScore = new Float64Array( n ).fill( Infinity );
	const fScore = new Float64Array( n ).fill( Infinity );
	const closed = new Uint8Array( n );
	const parentTri = new Int32Array( n ).fill( - 1 );
	const parentLink = new Array( n ).fill( null );
	const anchorPts = new Array( n ).fill( null );

	gScore[ startTriId ] = 0;
	fScore[ startTriId ] = dist2D( startPt, goalPt );
	anchorPts[ startTriId ] = startPt;

	const openSet = [ startTriId ];

	while ( openSet.length > 0 ) {

		let bestIdx = 0;
		let bestF = fScore[ openSet[ 0 ] ];
		for ( let i = 1; i < openSet.length; i ++ ) {

			const id = openSet[ i ];
			if ( fScore[ id ] < bestF ) {

				bestF = fScore[ id ];
				bestIdx = i;

			}

		}

		const currentId = openSet.splice( bestIdx, 1 )[ 0 ];
		if ( currentId === goalTriId ) {

			const links = [];
			let cur = goalTriId;
			while ( cur !== startTriId ) {

				links.push( parentLink[ cur ] );
				cur = parentTri[ cur ];

			}
			links.reverse();
			return links;

		}

		closed[ currentId ] = 1;
		const currentTri = triangles[ currentId ];
		const currentAnchor = anchorPts[ currentId ];

		for ( let i = 0; i < currentTri.neighbors.length; i ++ ) {

			const link = currentTri.neighbors[ i ];
			const nextId = link.neighborId;
			if ( closed[ nextId ] ) continue;

			const refX = ( currentAnchor.x + goalPt.x ) * 0.5;
			const refZ = ( currentAnchor.z + goalPt.z ) * 0.5;
			const portalPt = closestPointOnSegment2D(
				refX,
				refZ,
				link.left.x,
				link.left.z,
				link.right.x,
				link.right.z
			);

			const tentativeG = gScore[ currentId ] + dist2D( currentAnchor, portalPt );
			if ( tentativeG < gScore[ nextId ] ) {

				parentTri[ nextId ] = currentId;
				parentLink[ nextId ] = link;
				anchorPts[ nextId ] = portalPt;
				gScore[ nextId ] = tentativeG;
				fScore[ nextId ] = tentativeG + dist2D( portalPt, goalPt );

				if ( ! openSet.includes( nextId ) ) {

					openSet.push( nextId );

				}

			}

		}

	}

	return null;

}

function funnelStringPull( startPt, goalPt, channelLinks ) {

	const portals = [];
	for ( let i = 0; i < channelLinks.length; i ++ ) {

		portals.push( {
			left: { x: channelLinks[ i ].left.x, z: channelLinks[ i ].left.z },
			right: { x: channelLinks[ i ].right.x, z: channelLinks[ i ].right.z },
		} );

	}
	portals.push( {
		left: { x: goalPt.x, z: goalPt.z },
		right: { x: goalPt.x, z: goalPt.z },
	} );

	let portalApex = { x: startPt.x, z: startPt.z };
	let portalLeft = { x: startPt.x, z: startPt.z };
	let portalRight = { x: startPt.x, z: startPt.z };
	let apexIndex = - 1;
	let leftIndex = - 1;
	let rightIndex = - 1;

	const waypoints = [];
	const pushWaypoint = ( pt ) => {

		const prev = waypoints.length > 0 ? waypoints[ waypoints.length - 1 ] : startPt;
		if ( ! pointsEqual2D( prev, pt, 1e-3 ) ) {

			waypoints.push( { x: pt.x, z: pt.z } );

		}

	};

	const maxIter = portals.length * portals.length + 100;
	let iter = 0;

	for ( let i = 0; i < portals.length && iter < maxIter; i ++, iter ++ ) {

		if ( i === portals.length - 1 ) {

			if ( ! pointsEqual2D( portalApex, portalLeft ) && triArea2( portalApex, portalLeft, goalPt ) < - 1e-6 ) {

				pushWaypoint( portalLeft );
				portalApex = portalLeft;
				apexIndex = leftIndex;
				portalLeft = portalApex;
				portalRight = portalApex;
				leftIndex = apexIndex;
				rightIndex = apexIndex;
				i = apexIndex;
				continue;

			}

			if ( ! pointsEqual2D( portalApex, portalRight ) && triArea2( portalApex, portalRight, goalPt ) > 1e-6 ) {

				pushWaypoint( portalRight );
				portalApex = portalRight;
				apexIndex = rightIndex;
				portalLeft = portalApex;
				portalRight = portalApex;
				leftIndex = apexIndex;
				rightIndex = apexIndex;
				i = apexIndex;
				continue;

			}

			break;

		}

		const left = portals[ i ].left;
		const right = portals[ i ].right;

		// Update right side of funnel
		if ( triArea2( portalApex, portalRight, right ) <= 0 ) {

			if ( pointsEqual2D( portalApex, portalRight ) || triArea2( portalApex, portalLeft, right ) > 0 ) {

				portalRight = right;
				rightIndex = i;

			} else {

				pushWaypoint( portalLeft );
				portalApex = portalLeft;
				apexIndex = leftIndex;
				portalLeft = portalApex;
				portalRight = portalApex;
				leftIndex = apexIndex;
				rightIndex = apexIndex;
				i = apexIndex;
				continue;

			}

		}

		// Update left side of funnel
		if ( triArea2( portalApex, portalLeft, left ) >= 0 ) {

			if ( pointsEqual2D( portalApex, portalLeft ) || triArea2( portalApex, portalRight, left ) < 0 ) {

				portalLeft = left;
				leftIndex = i;

			} else {

				pushWaypoint( portalRight );
				portalApex = portalRight;
				apexIndex = rightIndex;
				portalLeft = portalApex;
				portalRight = portalApex;
				leftIndex = apexIndex;
				rightIndex = apexIndex;
				i = apexIndex;
				continue;

			}

		}

	}

	pushWaypoint( goalPt );

	if ( waypoints.length === 0 && ! pointsEqual2D( startPt, goalPt, 1e-3 ) ) {

		waypoints.push( { x: goalPt.x, z: goalPt.z } );

	}

	return waypoints;

}

function applyCornerInset( navMesh, startPt, rawWaypoints, cornerInset ) {

	if ( cornerInset <= 0 || rawWaypoints.length <= 1 ) return rawWaypoints;

	const adjusted = rawWaypoints.map( ( p ) => ( { x: p.x, z: p.z } ) );

	for ( let i = 0; i < adjusted.length - 1; i ++ ) {

		const prev = i === 0 ? startPt : adjusted[ i - 1 ];
		const curr = adjusted[ i ];
		const next = adjusted[ i + 1 ];

		const dPrev = dist2D( curr, prev );
		const dNext = dist2D( curr, next );
		if ( dPrev < 1e-3 || dNext < 1e-3 ) continue;

		// Bisector pointing away from the obstacle corner into the walkable interior
		const bx = - ( ( prev.x - curr.x ) / dPrev + ( next.x - curr.x ) / dNext );
		const bz = - ( ( prev.z - curr.z ) / dPrev + ( next.z - curr.z ) / dNext );
		const bLen = Math.hypot( bx, bz );
		if ( bLen < 1e-4 ) continue;

		const ux = bx / bLen;
		const uz = bz / bLen;

		const tryOffsets = [
			cornerInset,
			cornerInset * 0.7,
			cornerInset * 0.45,
			cornerInset * 0.25,
			2.0,
		];
		for ( const offset of tryOffsets ) {

			if ( offset <= 0 ) continue;
			const cand = { x: curr.x + ux * offset, z: curr.z + uz * offset };
			if (
				findTriangleAtXZ( navMesh, cand.x, cand.z, 1e-4 ) &&
				isSegmentWalkableUnified( navMesh, prev, cand ) &&
				isSegmentWalkableUnified( navMesh, cand, next )
			) {

				adjusted[ i ] = cand;
				break;

			}

		}

	}

	return adjusted;

}

/**
 * Smooths sharp corners along a waypoint list using quadratic Bézier fillets
 * validated against the unified walkable NavMesh.
 */
function smoothPathCorners( navMesh, startPt, waypoints, turnRadius ) {

	if ( turnRadius <= 0 || waypoints.length <= 1 ) return waypoints;

	const smoothed = [];
	let prevAnchor = startPt;

	for ( let i = 0; i < waypoints.length - 1; i ++ ) {

		const curr = waypoints[ i ];
		const next = waypoints[ i + 1 ];

		const dPrev = dist2D( curr, prevAnchor );
		const dNext = dist2D( curr, next );
		if ( dPrev < 4 || dNext < 4 ) {

			smoothed.push( { x: curr.x, z: curr.z } );
			prevAnchor = curr;
			continue;

		}

		const uxPrev = ( prevAnchor.x - curr.x ) / dPrev;
		const uzPrev = ( prevAnchor.z - curr.z ) / dPrev;
		const uxNext = ( next.x - curr.x ) / dNext;
		const uzNext = ( next.z - curr.z ) / dNext;

		// Skip nearly collinear segments (turn angle < ~10 degrees)
		const dot = Math.max( - 1, Math.min( 1, uxPrev * uxNext + uzPrev * uzNext ) );
		if ( dot < - 0.985 ) {

			smoothed.push( { x: curr.x, z: curr.z } );
			prevAnchor = curr;
			continue;

		}

		const maxDist = Math.min( turnRadius, dPrev * 0.85, dNext * 0.45 );
		if ( maxDist < 4 ) {

			smoothed.push( { x: curr.x, z: curr.z } );
			prevAnchor = curr;
			continue;

		}

		let acceptedArc = null;
		const scales = [ 1.0, 0.7, 0.45, 0.25 ];

		for ( const scale of scales ) {

			const d = maxDist * scale;
			if ( d < 3 ) continue;

			const pIn = { x: curr.x + uxPrev * d, z: curr.z + uzPrev * d };
			const pOut = { x: curr.x + uxNext * d, z: curr.z + uzNext * d };
			const segments = Math.max( 4, Math.min( 10, Math.ceil( d / 6 ) ) );

			const arcPts = [];
			let valid = true;

			for ( let s = 0; s <= segments; s ++ ) {

				const t = s / segments;
				const inv = 1 - t;
				const x = inv * inv * pIn.x + 2 * inv * t * curr.x + t * t * pOut.x;
				const z = inv * inv * pIn.z + 2 * inv * t * curr.z + t * t * pOut.z;

				if ( ! isPointInsideUnifiedNavMesh( navMesh, x, z ) ) {

					valid = false;
					break;

				}

				const pt = { x, z, isCurve: true };
				if ( arcPts.length > 0 && ! isSegmentWalkableUnified( navMesh, arcPts[ arcPts.length - 1 ], pt ) ) {

					valid = false;
					break;

				}

				arcPts.push( pt );

			}

			if ( valid && isSegmentWalkableUnified( navMesh, prevAnchor, pIn ) ) {

				acceptedArc = arcPts;
				break;

			}

		}

		if ( acceptedArc ) {

			for ( const pt of acceptedArc ) {

				smoothed.push( pt );

			}
			prevAnchor = acceptedArc[ acceptedArc.length - 1 ];

		} else {

			smoothed.push( { x: curr.x, z: curr.z } );
			prevAnchor = curr;

		}

	}

	smoothed.push( {
		x: waypoints[ waypoints.length - 1 ].x,
		z: waypoints[ waypoints.length - 1 ].z,
	} );

	return smoothed;

}

function isPointInsideUnifiedNavMesh( navMesh, x, z ) {

	if ( findTriangleAtXZ( navMesh, x, z, 1e-2 ) ) return true;

	if ( ! navMesh.bridges || navMesh.bridges.length === 0 ) return false;

	const maxBridgeDist = ( navMesh.maxGapDistance || 24 ) * 0.6;
	const maxBridgeDistSq = maxBridgeDist * maxBridgeDist;

	for ( const bridge of navMesh.bridges ) {

		const closest = closestPointOnSegment2D(
			x,
			z,
			bridge.left.x,
			bridge.left.z,
			bridge.right.x,
			bridge.right.z
		);
		if ( distSq2D( { x, z }, closest ) <= maxBridgeDistSq ) {

			return true;

		}

	}

	return false;

}

function isSegmentWalkableUnified( navMesh, a, b ) {

	const dist = dist2D( a, b );
	if ( dist < 1e-4 ) return true;

	const steps = Math.max( 8, Math.ceil( dist / 3 ) );
	for ( let i = 1; i < steps; i ++ ) {

		const t = i / steps;
		const sx = a.x + ( b.x - a.x ) * t;
		const sz = a.z + ( b.z - a.z ) * t;
		if ( ! isPointInsideUnifiedNavMesh( navMesh, sx, sz ) ) {

			return false;

		}

	}

	return true;

}

function shortcutWaypointsWithUnifiedLoS( navMesh, startPt, waypoints ) {

	if ( waypoints.length <= 1 ) return waypoints;

	const simplified = [];
	let current = startPt;
	let i = 0;

	while ( i < waypoints.length ) {

		let furthest = i;
		for ( let j = waypoints.length - 1; j > i; j -- ) {

			if ( isSegmentWalkableUnified( navMesh, current, waypoints[ j ] ) ) {

				furthest = j;
				break;

			}

		}

		simplified.push( waypoints[ furthest ] );
		current = waypoints[ furthest ];
		i = furthest + 1;

	}

	return simplified;

}

/**
 * Computes the shortest walkable path inside the NavMesh from startPos to goalPos.
 *
 * @param {object} navMesh NavMesh built by buildNavMeshFromGeometryData.
 * @param {{x:number, z:number}} startPos Start position in world XZ.
 * @param {{x:number, z:number}} goalPos Goal position in world XZ.
 * @param {{goalFaceIndex?:number, cornerInset?:number}} [options]
 * @returns {Array<{x:number, y:number, z:number}>|null} Ordered waypoints ending at goalPos, or null if unreachable.
 */
export function findNavPath( navMesh, startPos, goalPos, options = {} ) {

	if ( ! navMesh || ! navMesh.triangles || navMesh.triangles.length === 0 ) return null;

	const {
		goalFaceIndex = - 1,
		cornerInset = 2.0,
		turnRadius = 48.0,
		obstacles = navMesh.obstacles || [],
		avatarRadius = navMesh.avatarRadius || 0,
	} = options;

	const hasObstacles = Array.isArray( obstacles ) && obstacles.length > 0;
	const clearance = hasObstacles ? Math.max( 1, avatarRadius ) : 0;

	const startInside = findTriangleAtXZ( navMesh, startPos.x, startPos.z, 1e-2 );
	let startInfo = startInside
		? { tri: startInside, x: startPos.x, z: startPos.z }
		: findNearestPointOnNavMesh( navMesh, startPos.x, startPos.z );

	if ( ! startInfo ) return null;

	if ( hasObstacles && isPointBlockedByObstacles( startInfo.x, startInfo.z, obstacles, clearance * 0.9 ) ) {

		const pushedStart = pushPointOutOfObstacles( navMesh, startInfo, obstacles, clearance );
		if ( pushedStart ) {

			const pushedTri = findTriangleAtXZ( navMesh, pushedStart.x, pushedStart.z, 1e-2 );
			if ( pushedTri ) startInfo = { tri: pushedTri, x: pushedStart.x, z: pushedStart.z };

		}

	}

	let goalTri = null;
	let goalPt = { x: goalPos.x, z: goalPos.z };

	if ( goalFaceIndex >= 0 && navMesh.faceToTri.has( goalFaceIndex ) ) {

		goalTri = navMesh.triangles[ navMesh.faceToTri.get( goalFaceIndex ) ];

	} else {

		const goalInside = findTriangleAtXZ( navMesh, goalPos.x, goalPos.z, 1e-2 );
		if ( goalInside ) {

			goalTri = goalInside;

		} else {

			const nearestGoal = findNearestPointOnNavMesh( navMesh, goalPos.x, goalPos.z );
			if ( nearestGoal ) {

				goalTri = nearestGoal.tri;
				goalPt = { x: nearestGoal.x, z: nearestGoal.z };

			}

		}

	}

	if ( ! goalTri ) return null;

	if ( hasObstacles && isPointBlockedByObstacles( goalPt.x, goalPt.z, obstacles, clearance ) ) {

		const pushedGoal = pushPointOutOfObstacles( navMesh, goalPt, obstacles, clearance );
		if ( ! pushedGoal ) return null;
		const pushedGoalTri = findTriangleAtXZ( navMesh, pushedGoal.x, pushedGoal.z, 1e-2 );
		if ( ! pushedGoalTri ) return null;
		goalPt = pushedGoal;
		goalTri = pushedGoalTri;

	}

	const startPt = { x: startInfo.x, z: startInfo.z };

	if ( pointsEqual2D( startPt, goalPt, 1e-3 ) ) {

		return [ { x: goalPt.x, y: navMesh.floorY, z: goalPt.z } ];

	}

	if ( isSegmentWalkableUnified( navMesh, startPt, goalPt ) &&
		( ! hasObstacles || ! isSegmentBlockedByObstacles( startPt, goalPt, obstacles, clearance ) ) ) {

		return [ { x: goalPt.x, y: navMesh.floorY, z: goalPt.z } ];

	}

	if ( hasObstacles ) {

		const obstacleWaypoints = findPathWithObstaclesAStar(
			navMesh,
			startPt,
			goalPt,
			obstacles,
			clearance,
			cornerInset
		);

		if ( obstacleWaypoints && obstacleWaypoints.length > 0 ) {

			const smoothed = smoothPathCornersSafe( navMesh, startPt, obstacleWaypoints, turnRadius, obstacles, clearance );
			return smoothed.map( ( pt ) => ( {
				x: pt.x,
				y: navMesh.floorY,
				z: pt.z,
				isCurve: Boolean( pt.isCurve ),
			} ) );

		}

	}

	if ( startInfo.tri.id === goalTri.id ) {

		return [ { x: goalPt.x, y: navMesh.floorY, z: goalPt.z } ];

	}

	const channelLinks = findTriangleChannelAStar( navMesh, startInfo.tri.id, goalTri.id, startPt, goalPt );
	if ( ! channelLinks ) return null;

	const rawWaypoints = funnelStringPull( startPt, goalPt, channelLinks );
	const simplifiedWaypoints = shortcutWaypointsWithUnifiedLoS( navMesh, startPt, rawWaypoints );
	const insetWaypoints = applyCornerInset( navMesh, startPt, simplifiedWaypoints, cornerInset );
	const finalWaypoints = smoothPathCorners( navMesh, startPt, insetWaypoints, turnRadius );

	return finalWaypoints.map( ( pt ) => ( {
		x: pt.x,
		y: navMesh.floorY,
		z: pt.z,
		isCurve: Boolean( pt.isCurve ),
	} ) );

}

/**
 * Slides a blocked horizontal movement vector along the nearest NavMesh boundary edge.
 */
export function findEdgeSlideTarget( navMesh, curX, curZ, dx, dz ) {

	if ( ! navMesh || navMesh.boundaryEdges.length === 0 ) return null;

	let bestEdge = null;
	let bestDistSq = Infinity;

	for ( const edge of navMesh.boundaryEdges ) {

		const closest = closestPointOnSegment2D( curX, curZ, edge.a.x, edge.a.z, edge.b.x, edge.b.z );
		const dSq = distSq2D( { x: curX, z: curZ }, closest );
		if ( dSq < bestDistSq ) {

			bestDistSq = dSq;
			bestEdge = edge;

		}

	}

	if ( ! bestEdge ) return null;

	const ex = bestEdge.b.x - bestEdge.a.x;
	const ez = bestEdge.b.z - bestEdge.a.z;
	const eLenSq = ex * ex + ez * ez;
	if ( eLenSq < 1e-8 ) return null;

	const dot = ( dx * ex + dz * ez ) / eLenSq;
	const slideX = ex * dot;
	const slideZ = ez * dot;
	if ( slideX * slideX + slideZ * slideZ < 1e-8 ) return null;

	const candX = curX + slideX;
	const candZ = curZ + slideZ;

	if ( findTriangleAtXZ( navMesh, candX, candZ, 1e-3 ) ) {

		return { x: candX, z: candZ };

	}

	return null;

}

function pointInPolygon2D( x, z, poly ) {

	let inside = false;
	for ( let i = 0, j = poly.length - 1; i < poly.length; j = i ++ ) {

		const xi = poly[ i ].x;
		const zi = poly[ i ].z;
		const xj = poly[ j ].x;
		const zj = poly[ j ].z;

		const intersect = ( ( zi > z ) !== ( zj > z ) ) &&
			( x < ( xj - xi ) * ( z - zi ) / ( ( zj - zi ) || 1e-9 ) + xi );
		if ( intersect ) inside = ! inside;

	}
	return inside;

}

export function isPointBlockedByObstacles( x, z, obstacles, clearance ) {

	if ( ! obstacles || obstacles.length === 0 ) return false;
	const clearSq = clearance * clearance;

	for ( let p = 0; p < obstacles.length; p ++ ) {

		const poly = obstacles[ p ];
		if ( ! poly || poly.length < 3 ) continue;
		if ( pointInPolygon2D( x, z, poly ) ) return true;

		if ( clearance > 0 ) {

			for ( let i = 0; i < poly.length; i ++ ) {

				const a = poly[ i ];
				const b = poly[ ( i + 1 ) % poly.length ];
				const c = closestPointOnSegment2D( x, z, a.x, a.z, b.x, b.z );
				const dx = x - c.x;
				const dz = z - c.z;
				if ( dx * dx + dz * dz < clearSq ) return true;

			}

		}

	}

	return false;

}

function isSegmentBlockedByObstacles( a, b, obstacles, clearance ) {

	if ( ! obstacles || obstacles.length === 0 ) return false;
	const clearSq = clearance * clearance;
	const midX = ( a.x + b.x ) * 0.5;
	const midZ = ( a.z + b.z ) * 0.5;

	for ( let p = 0; p < obstacles.length; p ++ ) {

		const poly = obstacles[ p ];
		if ( ! poly || poly.length < 3 ) continue;
		if ( pointInPolygon2D( a.x, a.z, poly ) || pointInPolygon2D( b.x, b.z, poly ) || pointInPolygon2D( midX, midZ, poly ) ) {

			return true;

		}

		for ( let i = 0; i < poly.length; i ++ ) {

			const eA = poly[ i ];
			const eB = poly[ ( i + 1 ) % poly.length ];
			const closest = closestPointsBetweenSegments2D( a, b, eA, eB );
			if ( closest.distSq < clearSq ) return true;

		}

	}

	return false;

}

function pushPointOutOfObstacles( navMesh, pt, obstacles, clearance ) {

	let best = null;
	let bestDistSq = Infinity;
	const pushRadius = clearance + 3;

	for ( let p = 0; p < obstacles.length; p ++ ) {

		const poly = obstacles[ p ];
		if ( ! poly || poly.length < 3 ) continue;

		for ( let i = 0; i < poly.length; i ++ ) {

			const a = poly[ i ];
			const b = poly[ ( i + 1 ) % poly.length ];
			const c = closestPointOnSegment2D( pt.x, pt.z, a.x, a.z, b.x, b.z );

			const dx = b.x - a.x;
			const dz = b.z - a.z;
			const len = Math.hypot( dx, dz );
			if ( len < 1e-6 ) continue;

			let nx = - dz / len;
			let nz = dx / len;
			const midX = ( a.x + b.x ) * 0.5;
			const midZ = ( a.z + b.z ) * 0.5;
			if ( pointInPolygon2D( midX + nx * 0.2, midZ + nz * 0.2, poly ) ) {

				nx = - nx;
				nz = - nz;

			}

			const cand = { x: c.x + nx * pushRadius, z: c.z + nz * pushRadius };
			if ( findTriangleAtXZ( navMesh, cand.x, cand.z, 1e-3 ) && ! isPointBlockedByObstacles( cand.x, cand.z, obstacles, clearance * 0.95 ) ) {

				const dSq = distSq2D( pt, cand );
				if ( dSq < bestDistSq ) {

					bestDistSq = dSq;
					best = cand;

				}

			}

		}

	}

	if ( best ) return best;

	const dirs = 16;
	for ( let ring = 1; ring <= 4; ring ++ ) {

		const r = pushRadius * ring;
		for ( let d = 0; d < dirs; d ++ ) {

			const ang = ( d / dirs ) * Math.PI * 2;
			const cand = { x: pt.x + Math.cos( ang ) * r, z: pt.z + Math.sin( ang ) * r };
			if ( findTriangleAtXZ( navMesh, cand.x, cand.z, 1e-3 ) && ! isPointBlockedByObstacles( cand.x, cand.z, obstacles, clearance * 0.95 ) ) {

				return cand;

			}

		}

	}

	return null;

}

function getOutwardNormalForPolyEdge( a, b, poly ) {

	const dx = b.x - a.x;
	const dz = b.z - a.z;
	const len = Math.hypot( dx, dz );
	if ( len < 1e-6 ) return null;

	let nx = - dz / len;
	let nz = dx / len;
	const midX = ( a.x + b.x ) * 0.5;
	const midZ = ( a.z + b.z ) * 0.5;
	if ( pointInPolygon2D( midX + nx * 0.2, midZ + nz * 0.2, poly ) ) {

		nx = - nx;
		nz = - nz;

	}
	return { x: nx, z: nz };

}

function buildObstacleVisibilityNodes( navMesh, startPt, goalPt, obstacles, clearance, cornerInset ) {

	const nodes = [ startPt, goalPt ];
	const pushDist = clearance + 3;

	for ( let p = 0; p < obstacles.length; p ++ ) {

		const poly = obstacles[ p ];
		if ( ! poly || poly.length < 3 ) continue;

		for ( let i = 0; i < poly.length; i ++ ) {

			const prev = poly[ ( i - 1 + poly.length ) % poly.length ];
			const curr = poly[ i ];
			const next = poly[ ( i + 1 ) % poly.length ];

			const n1 = getOutwardNormalForPolyEdge( prev, curr, poly );
			const n2 = getOutwardNormalForPolyEdge( curr, next, poly );
			if ( ! n1 || ! n2 ) continue;

			const candidates = [
				{ x: curr.x + n1.x * pushDist, z: curr.z + n1.z * pushDist },
				{ x: curr.x + n2.x * pushDist, z: curr.z + n2.z * pushDist },
			];

			const bx = n1.x + n2.x;
			const bz = n1.z + n2.z;
			const bLen = Math.hypot( bx, bz );
			if ( bLen > 1e-4 ) {

				const ux = bx / bLen;
				const uz = bz / bLen;
				const dot = Math.max( 0.4, ux * n1.x + uz * n1.z );
				const miter = Math.min( pushDist * 1.8, pushDist / dot );
				candidates.push( { x: curr.x + ux * miter, z: curr.z + uz * miter } );

			}

			for ( const cand of candidates ) {

				if ( findTriangleAtXZ( navMesh, cand.x, cand.z, 1e-3 ) &&
					! isPointBlockedByObstacles( cand.x, cand.z, obstacles, clearance * 0.92 ) ) {

					nodes.push( cand );

				}

			}

		}

	}

	if ( navMesh.boundaryEdges && navMesh.boundaryEdges.length > 0 ) {

		const seen = new Set();
		const inset = Math.max( 6, cornerInset );
		for ( const edge of navMesh.boundaryEdges ) {

			const tri = navMesh.triangles[ edge.triId ];
			if ( ! tri ) continue;
			const pts = [ edge.a, edge.b ];
			for ( const v of pts ) {

				const key = `${ Math.round( v.x * 10 ) }_${ Math.round( v.z * 10 ) }`;
				if ( seen.has( key ) ) continue;
				seen.add( key );

				const dx = tri.centroid.x - v.x;
				const dz = tri.centroid.z - v.z;
				const len = Math.hypot( dx, dz );
				if ( len < 1e-4 ) continue;

				const cand = { x: v.x + ( dx / len ) * inset, z: v.z + ( dz / len ) * inset };
				if ( findTriangleAtXZ( navMesh, cand.x, cand.z, 1e-3 ) &&
					! isPointBlockedByObstacles( cand.x, cand.z, obstacles, clearance * 0.95 ) ) {

					nodes.push( cand );

				}

			}

		}

	}

	return nodes;

}

function findPathWithObstaclesAStar( navMesh, startPt, goalPt, obstacles, clearance, cornerInset ) {

	const nodes = buildObstacleVisibilityNodes( navMesh, startPt, goalPt, obstacles, clearance, cornerInset );
	const n = nodes.length;
	const startIdx = 0;
	const goalIdx = 1;

	const gScore = new Float64Array( n ).fill( Infinity );
	const fScore = new Float64Array( n ).fill( Infinity );
	const cameFrom = new Int32Array( n ).fill( - 1 );
	const closed = new Uint8Array( n );

	gScore[ startIdx ] = 0;
	fScore[ startIdx ] = dist2D( startPt, goalPt );
	const open = [ startIdx ];

	while ( open.length > 0 ) {

		let bestPos = 0;
		for ( let i = 1; i < open.length; i ++ ) {

			if ( fScore[ open[ i ] ] < fScore[ open[ bestPos ] ] ) bestPos = i;

		}

		const cur = open.splice( bestPos, 1 )[ 0 ];
		if ( cur === goalIdx ) {

			const path = [];
			let trace = goalIdx;
			while ( trace !== - 1 && trace !== startIdx ) {

				path.push( nodes[ trace ] );
				trace = cameFrom[ trace ];

			}
			path.reverse();
			return path;

		}

		if ( closed[ cur ] ) continue;
		closed[ cur ] = 1;

		for ( let nxt = 0; nxt < n; nxt ++ ) {

			if ( closed[ nxt ] || nxt === cur ) continue;

			const stepDist = dist2D( nodes[ cur ], nodes[ nxt ] );
			const tentativeG = gScore[ cur ] + stepDist;
			if ( tentativeG >= gScore[ nxt ] ) continue;

			if ( ! isSegmentWalkableUnified( navMesh, nodes[ cur ], nodes[ nxt ] ) ) continue;
			if ( isSegmentBlockedByObstacles( nodes[ cur ], nodes[ nxt ], obstacles, clearance ) ) continue;

			cameFrom[ nxt ] = cur;
			gScore[ nxt ] = tentativeG;
			fScore[ nxt ] = tentativeG + dist2D( nodes[ nxt ], goalPt );
			if ( ! open.includes( nxt ) ) open.push( nxt );

		}

	}

	return null;

}

function smoothPathCornersSafe( navMesh, startPt, waypoints, turnRadius, obstacles, clearance ) {

	const smoothed = smoothPathCorners( navMesh, startPt, waypoints, turnRadius );
	if ( ! obstacles || obstacles.length === 0 ) return smoothed;

	for ( let i = 0; i < smoothed.length; i ++ ) {

		if ( smoothed[ i ].isCurve && isPointBlockedByObstacles( smoothed[ i ].x, smoothed[ i ].z, obstacles, clearance * 0.9 ) ) {

			return waypoints;

		}

	}
	return smoothed;

}

export function findObstacleSlideTarget( navMesh, curX, curZ, dx, dz, obstacles, clearance ) {

	if ( ! obstacles || obstacles.length === 0 ) return null;
	const nextX = curX + dx;
	const nextZ = curZ + dz;
	let bestEdgeA = null;
	let bestEdgeB = null;
	let bestDistSq = Infinity;

	for ( let p = 0; p < obstacles.length; p ++ ) {

		const poly = obstacles[ p ];
		if ( ! poly || poly.length < 3 ) continue;
		for ( let i = 0; i < poly.length; i ++ ) {

			const a = poly[ i ];
			const b = poly[ ( i + 1 ) % poly.length ];
			const c = closestPointOnSegment2D( nextX, nextZ, a.x, a.z, b.x, b.z );
			const dSq = distSq2D( { x: nextX, z: nextZ }, c );
			if ( dSq < bestDistSq ) {

				bestDistSq = dSq;
				bestEdgeA = a;
				bestEdgeB = b;

			}

		}

	}

	if ( ! bestEdgeA || ! bestEdgeB ) return null;

	const ex = bestEdgeB.x - bestEdgeA.x;
	const ez = bestEdgeB.z - bestEdgeA.z;
	const eLenSq = ex * ex + ez * ez;
	if ( eLenSq < 1e-8 ) return null;

	const dot = ( dx * ex + dz * ez ) / eLenSq;
	const slideX = ex * dot;
	const slideZ = ez * dot;
	if ( slideX * slideX + slideZ * slideZ < 1e-8 ) return null;

	const candX = curX + slideX;
	const candZ = curZ + slideZ;

	if ( findTriangleAtXZ( navMesh, candX, candZ, 1e-3 ) &&
		! isPointBlockedByObstacles( candX, candZ, obstacles, clearance ) ) {

		return { x: candX, z: candZ };

	}

	return null;

}

