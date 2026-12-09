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

function findTriangleChannelAStar( navMesh, startTriId, goalTriId, startPt, goalPt, obstacles = [], clearance = 0 ) {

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

			let stepCost = dist2D( currentAnchor, portalPt );
			if ( obstacles.length > 0 && clearance > 0 ) {

				stepCost += computeSegmentObstaclePenalty( currentAnchor, portalPt, obstacles, clearance );

			}

			const tentativeG = gScore[ currentId ] + stepCost;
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

function pointInPolygon2D( px, pz, pts ) {

	if ( ! pts || pts.length < 3 ) return false;

	let inside = false;
	for ( let i = 0, j = pts.length - 1; i < pts.length; j = i ++ ) {

		const xi = pts[ i ].x;
		const zi = pts[ i ].z;
		const xj = pts[ j ].x;
		const zj = pts[ j ].z;

		const intersect = ( ( zi > pz ) !== ( zj > pz ) ) &&
			( px < ( xj - xi ) * ( pz - zi ) / ( ( zj - zi ) || 1e-12 ) + xi );
		if ( intersect ) inside = ! inside;

	}

	return inside;

}

function getObstacleEdges( obs ) {

	const pts = obs && obs.points;
	if ( ! pts || pts.length < 2 ) return [];

	if ( pts.length === 2 ) {

		return [ { a: pts[ 0 ], b: pts[ 1 ] } ];

	}

	const edges = [];
	for ( let i = 0; i < pts.length; i ++ ) {

		edges.push( { a: pts[ i ], b: pts[ ( i + 1 ) % pts.length ] } );

	}
	return edges;

}

function closestPointOnObstacle2D( px, pz, obs ) {

	const pts = obs && obs.points;
	if ( ! pts || pts.length === 0 ) {

		return { x: px, z: pz, dist: Infinity, inside: false };

	}

	if ( pts.length === 1 ) {

		return {
			x: pts[ 0 ].x,
			z: pts[ 0 ].z,
			dist: Math.hypot( px - pts[ 0 ].x, pz - pts[ 0 ].z ),
			inside: false,
		};

	}

	const edges = getObstacleEdges( obs );
	let bestX = pts[ 0 ].x;
	let bestZ = pts[ 0 ].z;
	let bestDistSq = Infinity;

	for ( let i = 0; i < edges.length; i ++ ) {

		const e = edges[ i ];
		const c = closestPointOnSegment2D( px, pz, e.a.x, e.a.z, e.b.x, e.b.z );
		const dx = px - c.x;
		const dz = pz - c.z;
		const dSq = dx * dx + dz * dz;
		if ( dSq < bestDistSq ) {

			bestDistSq = dSq;
			bestX = c.x;
			bestZ = c.z;

		}

	}

	const inside = pts.length >= 3 && pointInPolygon2D( px, pz, pts );
	return {
		x: bestX,
		z: bestZ,
		dist: inside ? 0 : Math.sqrt( bestDistSq ),
		inside,
	};

}

function minDistPointToObstacles( p, obstacles ) {

	let bestDist = Infinity;
	let bestObs = null;
	let bestClosest = null;

	for ( let i = 0; i < obstacles.length; i ++ ) {

		const c = closestPointOnObstacle2D( p.x, p.z, obstacles[ i ] );
		if ( c.dist < bestDist ) {

			bestDist = c.dist;
			bestObs = obstacles[ i ];
			bestClosest = c;

		}

	}

	return { dist: bestDist, obstacle: bestObs, closest: bestClosest };

}

function distanceSegmentToObstacle2D( a, b, obs ) {

	const pts = obs && obs.points;
	if ( ! pts || pts.length === 0 ) {

		return { dist: Infinity, pSeg: a, pObs: a };

	}

	if ( pts.length === 1 ) {

		const pSeg = closestPointOnSegment2D( pts[ 0 ].x, pts[ 0 ].z, a.x, a.z, b.x, b.z );
		return {
			dist: dist2D( pSeg, pts[ 0 ] ),
			pSeg,
			pObs: pts[ 0 ],
		};

	}

	if ( pts.length >= 3 ) {

		const mid = { x: ( a.x + b.x ) * 0.5, z: ( a.z + b.z ) * 0.5 };
		if ( pointInPolygon2D( a.x, a.z, pts ) || pointInPolygon2D( b.x, b.z, pts ) || pointInPolygon2D( mid.x, mid.z, pts ) ) {

			const cMid = closestPointOnObstacle2D( mid.x, mid.z, obs );
			return { dist: 0, pSeg: mid, pObs: { x: cMid.x, z: cMid.z } };

		}

	}

	const edges = getObstacleEdges( obs );
	let bestDistSq = Infinity;
	let bestP1 = a;
	let bestP2 = pts[ 0 ];

	for ( let i = 0; i < edges.length; i ++ ) {

		const e = edges[ i ];
		const res = closestPointsBetweenSegments2D( a, b, e.a, e.b );
		if ( res.distSq < bestDistSq ) {

			bestDistSq = res.distSq;
			bestP1 = res.p1;
			bestP2 = res.p2;
			if ( bestDistSq <= 1e-10 ) break;

		}

	}

	return {
		dist: Math.sqrt( bestDistSq ),
		pSeg: bestP1,
		pObs: bestP2,
	};

}

function getObstacleClearance( obs, defaultClearance ) {

	if ( obs && typeof obs.clearance === 'number' && obs.clearance > 0 ) return obs.clearance;
	if ( obs && typeof obs.clearanceScale === 'number' && obs.clearanceScale > 0 ) return defaultClearance * obs.clearanceScale;
	return defaultClearance;

}

function segmentViolatesObstacle( a, b, obs, clearance, toleranceScale = 1 ) {

	const effClearance = getObstacleClearance( obs, clearance ) * toleranceScale;
	if ( effClearance <= 0 ) return null;

	const res = distanceSegmentToObstacle2D( a, b, obs );
	if ( res.dist >= effClearance - 1e-3 ) return null;

	const distA = closestPointOnObstacle2D( a.x, a.z, obs ).dist;
	const distB = closestPointOnObstacle2D( b.x, b.z, obs ).dist;
	const minEndDist = Math.min( distA, distB );

	const hitsObstacle = res.dist < 1.0 && minEndDist >= 1.0;
	const dipsCloser = res.dist < minEndDist - 0.5;
	const bothClear = distA >= effClearance - 0.5 && distB >= effClearance - 0.5;

	if ( hitsObstacle || dipsCloser || bothClear ) {

		return {
			dist: res.dist,
			pSeg: res.pSeg,
			pObs: res.pObs,
			distA,
			distB,
			effClearance,
		};

	}

	return null;

}

function computeSegmentObstaclePenalty( a, b, obstacles, clearance ) {

	if ( ! obstacles || obstacles.length === 0 || clearance <= 0 ) return 0;

	let penalty = 0;
	for ( let i = 0; i < obstacles.length; i ++ ) {

		const v = segmentViolatesObstacle( a, b, obstacles[ i ], clearance );
		if ( ! v ) continue;

		const effClearance = v.effClearance;
		const deficit = Math.max( 0, effClearance - v.dist );
		if ( v.dist < 1.0 ) {

			penalty += effClearance * 12 + deficit * 8;

		} else {

			penalty += deficit * 4.5;

		}

	}

	return penalty;

}

function computeConvexHull2D( rawPts ) {

	if ( ! rawPts || rawPts.length <= 1 ) return rawPts ? rawPts.map( ( p ) => ( { x: p.x, z: p.z } ) ) : [];

	const pts = rawPts
		.map( ( p ) => ( { x: p.x, z: p.z } ) )
		.sort( ( p1, p2 ) => ( Math.abs( p1.x - p2.x ) > 1e-5 ? p1.x - p2.x : p1.z - p2.z ) );

	const unique = [ pts[ 0 ] ];
	for ( let i = 1; i < pts.length; i ++ ) {

		if ( ! pointsEqual2D( pts[ i ], unique[ unique.length - 1 ], 1e-4 ) ) {

			unique.push( pts[ i ] );

		}

	}

	if ( unique.length <= 2 ) return unique;

	const lower = [];
	for ( let i = 0; i < unique.length; i ++ ) {

		const p = unique[ i ];
		while ( lower.length >= 2 && triArea2( lower[ lower.length - 2 ], lower[ lower.length - 1 ], p ) <= 1e-5 ) {

			lower.pop();

		}
		lower.push( p );

	}

	const upper = [];
	for ( let i = unique.length - 1; i >= 0; i -- ) {

		const p = unique[ i ];
		while ( upper.length >= 2 && triArea2( upper[ upper.length - 2 ], upper[ upper.length - 1 ], p ) <= 1e-5 ) {

			upper.pop();

		}
		upper.push( p );

	}

	lower.pop();
	upper.pop();
	return lower.concat( upper );

}

function buildObstacleClearanceRing( navMesh, obs, clearance ) {

	const hull = computeConvexHull2D( obs.points );
	if ( hull.length === 0 ) return [];

	const effClearance = getObstacleClearance( obs, clearance );
	const r = effClearance * 1.03;
	const rawCandidates = [];

	if ( hull.length === 1 ) {

		const c = hull[ 0 ];
		for ( let i = 0; i < 8; i ++ ) {

			const ang = ( i / 8 ) * Math.PI * 2;
			rawCandidates.push( {
				x: c.x + Math.cos( ang ) * r,
				z: c.z + Math.sin( ang ) * r,
				anchor: c,
			} );

		}

	} else if ( hull.length === 2 ) {

		const p0 = hull[ 0 ];
		const p1 = hull[ 1 ];
		const dx = p1.x - p0.x;
		const dz = p1.z - p0.z;
		const len = Math.hypot( dx, dz );

		if ( len < 1e-4 ) {

			for ( let i = 0; i < 8; i ++ ) {

				const ang = ( i / 8 ) * Math.PI * 2;
				rawCandidates.push( {
					x: p0.x + Math.cos( ang ) * r,
					z: p0.z + Math.sin( ang ) * r,
					anchor: p0,
				} );

			}

		} else {

			const ux = dx / len;
			const uz = dz / len;
			const nx = - uz;
			const nz = ux;
			const diag = Math.SQRT1_2;

			rawCandidates.push(
				{ x: p0.x + nx * r, z: p0.z + nz * r, anchor: p0 },
				{ x: p1.x + nx * r, z: p1.z + nz * r, anchor: p1 },
				{ x: p1.x + ( ux * diag + nx * diag ) * r, z: p1.z + ( uz * diag + nz * diag ) * r, anchor: p1 },
				{ x: p1.x + ux * r, z: p1.z + uz * r, anchor: p1 },
				{ x: p1.x + ( ux * diag - nx * diag ) * r, z: p1.z + ( uz * diag - nz * diag ) * r, anchor: p1 },
				{ x: p1.x - nx * r, z: p1.z - nz * r, anchor: p1 },
				{ x: p0.x - nx * r, z: p0.z - nz * r, anchor: p0 },
				{ x: p0.x + ( - ux * diag - nx * diag ) * r, z: p0.z + ( - uz * diag - nz * diag ) * r, anchor: p0 },
				{ x: p0.x - ux * r, z: p0.z - uz * r, anchor: p0 },
				{ x: p0.x + ( - ux * diag + nx * diag ) * r, z: p0.z + ( - uz * diag + nz * diag ) * r, anchor: p0 }
			);

		}

	} else {

		// Hull is CCW in XZ (triArea2 > 0), so outward normal of edge (a -> b) is (dz, -dx) / len
		const m = hull.length;
		for ( let i = 0; i < m; i ++ ) {

			const prev = hull[ ( i - 1 + m ) % m ];
			const curr = hull[ i ];
			const next = hull[ ( i + 1 ) % m ];

			const d1x = curr.x - prev.x;
			const d1z = curr.z - prev.z;
			const l1 = Math.hypot( d1x, d1z ) || 1;
			const n1x = d1z / l1;
			const n1z = - d1x / l1;

			const d2x = next.x - curr.x;
			const d2z = next.z - curr.z;
			const l2 = Math.hypot( d2x, d2z ) || 1;
			const n2x = d2z / l2;
			const n2z = - d2x / l2;

			let bx = n1x + n2x;
			let bz = n1z + n2z;
			const bLen = Math.hypot( bx, bz );
			if ( bLen > 1e-4 ) {

				bx /= bLen;
				bz /= bLen;

			} else {

				bx = n1x;
				bz = n1z;

			}

			rawCandidates.push(
				{ x: curr.x + n1x * r, z: curr.z + n1z * r, anchor: curr },
				{ x: curr.x + bx * r, z: curr.z + bz * r, anchor: curr },
				{ x: curr.x + n2x * r, z: curr.z + n2z * r, anchor: curr }
			);

		}

	}

	const scales = [ 1.0, 0.85, 0.7, 0.55, 0.4, 0.25, 0.14 ];
	const walkableNodes = [];

	for ( let i = 0; i < rawCandidates.length; i ++ ) {

		const c = rawCandidates[ i ];
		const dx = c.x - c.anchor.x;
		const dz = c.z - c.anchor.z;

		for ( let s = 0; s < scales.length; s ++ ) {

			const px = c.anchor.x + dx * scales[ s ];
			const pz = c.anchor.z + dz * scales[ s ];
			if ( isPointInsideUnifiedNavMesh( navMesh, px, pz ) ) {

				const obsDist = closestPointOnObstacle2D( px, pz, obs ).dist;
				if ( obsDist >= 1.0 ) {

					walkableNodes.push( { x: px, z: pz, clearanceRatio: scales[ s ] } );

				}
				break;

			}

		}

	}

	return walkableNodes;

}

function findDetourAroundObstacle( navMesh, a, b, obs, allObstacles, clearance ) {

	const ringNodes = buildObstacleClearanceRing( navMesh, obs, clearance );
	if ( ringNodes.length === 0 ) return null;

	const nodes = [ a, b, ...ringNodes ];
	const n = nodes.length;
	const dist = new Float64Array( n ).fill( Infinity );
	const parent = new Int32Array( n ).fill( - 1 );
	const visited = new Uint8Array( n );

	dist[ 0 ] = 0;

	for ( let step = 0; step < n; step ++ ) {

		let u = - 1;
		let bestD = Infinity;
		for ( let i = 0; i < n; i ++ ) {

			if ( ! visited[ i ] && dist[ i ] < bestD ) {

				bestD = dist[ i ];
				u = i;

			}

		}

		if ( u === - 1 || u === 1 ) break;
		visited[ u ] = 1;

		for ( let v = 0; v < n; v ++ ) {

			if ( visited[ v ] || v === u ) continue;
			// Do not take the direct (0 -> 1) edge we are trying to detour around
			if ( u === 0 && v === 1 ) continue;

			const pU = nodes[ u ];
			const pV = nodes[ v ];

			if ( ! isSegmentWalkableUnified( navMesh, pU, pV ) ) continue;

			const segToObs = distanceSegmentToObstacle2D( pU, pV, obs );
			// Never cut physically through the obstacle itself
			if ( segToObs.dist < 1.0 ) {

				const endU = closestPointOnObstacle2D( pU.x, pU.z, obs ).dist;
				const endV = closestPointOnObstacle2D( pV.x, pV.z, obs ).dist;
				if ( Math.min( endU, endV ) >= 1.0 ) continue;

			}

			const edgeLen = dist2D( pU, pV );
			let cost = edgeLen;

			// Strongly penalize edges that dip inside clearance of this obstacle or others
			const obsPenalty = computeSegmentObstaclePenalty( pU, pV, allObstacles, clearance );
			cost += obsPenalty;

			// Slight preference for full-clearance ring nodes over shrunk tight-corridor nodes
			if ( v >= 2 && nodes[ v ].clearanceRatio < 1.0 ) {

				cost += ( 1.0 - nodes[ v ].clearanceRatio ) * getObstacleClearance( obs, clearance ) * 2.0;

			}

			if ( dist[ u ] + cost < dist[ v ] ) {

				dist[ v ] = dist[ u ] + cost;
				parent[ v ] = u;

			}

		}

	}

	if ( parent[ 1 ] === - 1 ) return null;

	const detour = [];
	let cur = parent[ 1 ];
	while ( cur !== 0 && cur !== - 1 ) {

		detour.push( { x: nodes[ cur ].x, z: nodes[ cur ].z } );
		cur = parent[ cur ];

	}
	detour.reverse();
	return detour.length > 0 ? detour : null;

}

function pushIntermediateWaypointsFromObstacles( navMesh, startPt, waypoints, obstacles, clearance ) {

	if ( ! obstacles || obstacles.length === 0 || clearance <= 0 || waypoints.length <= 1 ) {

		return waypoints;

	}

	const adjusted = waypoints.map( ( p ) => ( { x: p.x, z: p.z } ) );

	// Never move the final waypoint (goalPt)
	for ( let i = 0; i < adjusted.length - 1; i ++ ) {

		const curr = adjusted[ i ];
		const closestInfo = minDistPointToObstacles( curr, obstacles );
		const obsClearance = getObstacleClearance( closestInfo.obstacle, clearance );
		if ( ! closestInfo.obstacle || closestInfo.dist >= obsClearance - 0.5 ) continue;

		const obsPt = closestInfo.closest;
		let dx = curr.x - obsPt.x;
		let dz = curr.z - obsPt.z;
		let len = Math.hypot( dx, dz );

		if ( len < 1e-4 ) {

			const prev = i === 0 ? startPt : adjusted[ i - 1 ];
			const next = adjusted[ i + 1 ];
			const dPrev = dist2D( curr, prev ) || 1;
			const dNext = dist2D( curr, next ) || 1;
			dx = - ( ( prev.x - curr.x ) / dPrev + ( next.x - curr.x ) / dNext );
			dz = - ( ( prev.z - curr.z ) / dPrev + ( next.z - curr.z ) / dNext );
			len = Math.hypot( dx, dz );

		}

		if ( len < 1e-4 ) continue;
		const ux = dx / len;
		const uz = dz / len;

		const scales = [ 1.04, 0.88, 0.72, 0.56, 0.4, 0.25 ];
		for ( let s = 0; s < scales.length; s ++ ) {

			const targetDist = obsClearance * scales[ s ];
			if ( targetDist <= closestInfo.dist + 0.5 ) continue;
			const cand = {
				x: obsPt.x + ux * targetDist,
				z: obsPt.z + uz * targetDist,
			};
			if ( isPointInsideUnifiedNavMesh( navMesh, cand.x, cand.z ) ) {

				const candClearance = minDistPointToObstacles( cand, obstacles ).dist;
				if ( candClearance > closestInfo.dist + 0.5 ) {

					adjusted[ i ] = cand;
					break;

				}

			}

		}

	}

	return adjusted;

}

function enforceObstacleClearanceOnPath( navMesh, startPt, waypoints, obstacles, clearance ) {

	if ( ! obstacles || obstacles.length === 0 || clearance <= 0 || waypoints.length === 0 ) {

		return waypoints;

	}

	let current = pushIntermediateWaypointsFromObstacles( navMesh, startPt, waypoints, obstacles, clearance );
	const maxIterations = 12;
	const maxWaypoints = 48;

	for ( let iter = 0; iter < maxIterations && current.length < maxWaypoints; iter ++ ) {

		let worstSegIdx = - 1;
		let worstObs = null;
		let worstViolationDist = Infinity;

		for ( let i = 0; i < current.length; i ++ ) {

			const a = i === 0 ? startPt : current[ i - 1 ];
			const b = current[ i ];

			for ( let o = 0; o < obstacles.length; o ++ ) {

				const v = segmentViolatesObstacle( a, b, obstacles[ o ], clearance, 0.96 );
				if ( v && v.dist < worstViolationDist ) {

					worstViolationDist = v.dist;
					worstSegIdx = i;
					worstObs = obstacles[ o ];

				}

			}

		}

		if ( worstSegIdx === - 1 || ! worstObs ) break;

		const segA = worstSegIdx === 0 ? startPt : current[ worstSegIdx - 1 ];
		const segB = current[ worstSegIdx ];
		const detour = findDetourAroundObstacle( navMesh, segA, segB, worstObs, obstacles, clearance );
		if ( ! detour || detour.length === 0 ) break;

		// Verify detour actually improves clearance over the violated segment
		let detourMinDist = Infinity;
		for ( let k = 0; k <= detour.length; k ++ ) {

			const p1 = k === 0 ? segA : detour[ k - 1 ];
			const p2 = k === detour.length ? segB : detour[ k ];
			const d = distanceSegmentToObstacle2D( p1, p2, worstObs ).dist;
			if ( d < detourMinDist ) detourMinDist = d;

		}

		if ( detourMinDist <= worstViolationDist + 0.5 ) break;

		current = [
			...current.slice( 0, worstSegIdx ),
			...detour,
			...current.slice( worstSegIdx ),
		];

	}

	return current;

}

function applyCornerInset( navMesh, startPt, rawWaypoints, cornerInset, obstacles = [], clearance = 0 ) {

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
		const currObsDist = obstacles.length > 0 ? minDistPointToObstacles( curr, obstacles ).dist : Infinity;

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

				if ( obstacles.length > 0 && clearance > 0 ) {

					const candObsInfo = minDistPointToObstacles( cand, obstacles );
					const candObsClearance = getObstacleClearance( candObsInfo.obstacle, clearance );
					if ( candObsInfo.dist < candObsClearance && candObsInfo.dist < currObsDist - 0.5 ) continue;

				}

				adjusted[ i ] = cand;
				break;

			}

		}

	}

	return adjusted;

}

/**
 * Smooths sharp corners along a waypoint list using quadratic Bézier fillets
 * validated against the unified walkable NavMesh and obstacle clearance.
 */
function smoothPathCorners( navMesh, startPt, waypoints, turnRadius, obstacles = [], clearance = 0 ) {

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

		const nextLimit = i === waypoints.length - 2 ? dNext * 0.85 : dNext * 0.45;
		const maxDist = Math.min( turnRadius, dPrev * 0.85, nextLimit );
		if ( maxDist < 4 ) {

			smoothed.push( { x: curr.x, z: curr.z } );
			prevAnchor = curr;
			continue;

		}

		let acceptedArc = null;
		const scales = [ 1.0, 0.7, 0.45, 0.25 ];
		const closestObsInfo = obstacles.length > 0 ? minDistPointToObstacles( curr, obstacles ) : { dist: Infinity, closest: null, obstacle: null };
		const currObsDist = closestObsInfo.dist;
		const currObsClearance = getObstacleClearance( closestObsInfo.obstacle, clearance );

		let outDirX = 0;
		let outDirZ = 0;
		if ( closestObsInfo.closest && currObsDist < currObsClearance * 1.6 ) {

			const odx = curr.x - closestObsInfo.closest.x;
			const odz = curr.z - closestObsInfo.closest.z;
			const oLen = Math.hypot( odx, odz );
			if ( oLen > 1e-4 ) {

				outDirX = odx / oLen;
				outDirZ = odz / oLen;

			}

		}

		const pushFactors = ( outDirX !== 0 || outDirZ !== 0 ) && clearance > 0
			? [ 0, 0.18, 0.35, 0.52, 0.7 ]
			: [ 0 ];

		for ( const scale of scales ) {

			const d = maxDist * scale;
			if ( d < 3 ) continue;

			const pIn = { x: curr.x + uxPrev * d, z: curr.z + uzPrev * d };
			const pOut = { x: curr.x + uxNext * d, z: curr.z + uzNext * d };
			if ( ! isSegmentWalkableUnified( navMesh, prevAnchor, pIn ) ) continue;

			let minArcClearance = 0;
			if ( obstacles.length > 0 && clearance > 0 ) {

				const pInObsDist = minDistPointToObstacles( pIn, obstacles ).dist;
				const pOutObsDist = minDistPointToObstacles( pOut, obstacles ).dist;
				const minEndpointDist = Math.min( currObsDist, pInObsDist, pOutObsDist );
				minArcClearance = Math.min( currObsClearance * 0.92, Math.max( 1.0, minEndpointDist - 0.5 ) );

			}

			const segments = Math.max( 4, Math.min( 10, Math.ceil( d / 6 ) ) );

			for ( const pushFactor of pushFactors ) {

				const pushDist = currObsClearance * pushFactor;
				const ctrlX = curr.x + outDirX * pushDist;
				const ctrlZ = curr.z + outDirZ * pushDist;

				const arcPts = [];
				let valid = true;

				for ( let s = 0; s <= segments; s ++ ) {

					const t = s / segments;
					const inv = 1 - t;
					const x = inv * inv * pIn.x + 2 * inv * t * ctrlX + t * t * pOut.x;
					const z = inv * inv * pIn.z + 2 * inv * t * ctrlZ + t * t * pOut.z;

					if ( ! isPointInsideUnifiedNavMesh( navMesh, x, z ) ) {

						valid = false;
						break;

					}

					if ( obstacles.length > 0 && clearance > 0 ) {

						const ptObsDist = minDistPointToObstacles( { x, z }, obstacles ).dist;
						if ( ptObsDist < minArcClearance ) {

							valid = false;
							break;

						}

					}

					const pt = { x, z, isCurve: true };
					if ( arcPts.length > 0 && ! isSegmentWalkableUnified( navMesh, arcPts[ arcPts.length - 1 ], pt ) ) {

						valid = false;
						break;

					}

					arcPts.push( pt );

				}

				if ( valid ) {

					acceptedArc = arcPts;
					break;

				}

			}

			if ( acceptedArc ) break;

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

function isSegmentClearOfObstacles( a, b, obstacles, clearance ) {

	if ( ! obstacles || obstacles.length === 0 || clearance <= 0 ) return true;

	for ( let i = 0; i < obstacles.length; i ++ ) {

		if ( segmentViolatesObstacle( a, b, obstacles[ i ], clearance, 0.96 ) ) {

			return false;

		}

	}

	return true;

}

function shortcutWaypointsWithUnifiedLoS( navMesh, startPt, waypoints, obstacles = [], clearance = 0 ) {

	if ( waypoints.length <= 1 ) return waypoints;

	const simplified = [];
	let current = startPt;
	let i = 0;

	while ( i < waypoints.length ) {

		let furthest = i;
		for ( let j = waypoints.length - 1; j > i; j -- ) {

			if (
				isSegmentWalkableUnified( navMesh, current, waypoints[ j ] ) &&
				isSegmentClearOfObstacles( current, waypoints[ j ], obstacles, clearance )
			) {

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
 * @param {{goalFaceIndex?:number, cornerInset?:number, turnRadius?:number, obstacles?:Array<{points:Array<{x:number, z:number}>}>, obstacleClearance?:number}} [options]
 * @returns {Array<{x:number, y:number, z:number}>|null} Ordered waypoints ending at goalPos, or null if unreachable.
 */
export function findNavPath( navMesh, startPos, goalPos, options = {} ) {

	if ( ! navMesh || ! navMesh.triangles || navMesh.triangles.length === 0 ) return null;

	const {
		goalFaceIndex = - 1,
		cornerInset = 2.0,
		turnRadius = 48.0,
		obstacles = [],
		obstacleClearance = 0,
	} = options;

	const validObstacles = Array.isArray( obstacles )
		? obstacles.filter( ( o ) => o && Array.isArray( o.points ) && o.points.length > 0 )
		: [];
	const clearance = validObstacles.length > 0 ? Math.max( 0, Number( obstacleClearance ) || 0 ) : 0;

	const startInside = findTriangleAtXZ( navMesh, startPos.x, startPos.z, 1e-2 );
	const startInfo = startInside
		? { tri: startInside, x: startPos.x, z: startPos.z }
		: findNearestPointOnNavMesh( navMesh, startPos.x, startPos.z );

	if ( ! startInfo ) return null;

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

	const startPt = { x: startInfo.x, z: startInfo.z };

	if ( pointsEqual2D( startPt, goalPt, 1e-3 ) ) {

		return [ { x: goalPt.x, y: navMesh.floorY, z: goalPt.z } ];

	}

	let baseWaypoints = null;

	if ( isSegmentWalkableUnified( navMesh, startPt, goalPt ) || startInfo.tri.id === goalTri.id ) {

		if ( isSegmentClearOfObstacles( startPt, goalPt, validObstacles, clearance ) ) {

			return [ { x: goalPt.x, y: navMesh.floorY, z: goalPt.z } ];

		}

		baseWaypoints = [ { x: goalPt.x, z: goalPt.z } ];

	} else {

		const channelLinks = findTriangleChannelAStar(
			navMesh,
			startInfo.tri.id,
			goalTri.id,
			startPt,
			goalPt,
			validObstacles,
			clearance
		);
		if ( ! channelLinks ) return null;

		const rawWaypoints = funnelStringPull( startPt, goalPt, channelLinks );
		const simplifiedWaypoints = shortcutWaypointsWithUnifiedLoS(
			navMesh,
			startPt,
			rawWaypoints,
			validObstacles,
			clearance
		);
		baseWaypoints = applyCornerInset(
			navMesh,
			startPt,
			simplifiedWaypoints,
			cornerInset,
			validObstacles,
			clearance
		);

	}

	let clearedWaypoints = baseWaypoints;
	if ( validObstacles.length > 0 && clearance > 0 ) {

		clearedWaypoints = enforceObstacleClearanceOnPath(
			navMesh,
			startPt,
			baseWaypoints,
			validObstacles,
			clearance
		);
		clearedWaypoints = shortcutWaypointsWithUnifiedLoS(
			navMesh,
			startPt,
			clearedWaypoints,
			validObstacles,
			clearance
		);

	}

	const finalWaypoints = smoothPathCorners(
		navMesh,
		startPt,
		clearedWaypoints,
		turnRadius,
		validObstacles,
		clearance
	);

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

/**
 * Resolves 2D XZ collision against occluder obstacles, pushing/sliding the target point
 * outside the obstacle clearance radius so the avatar stops or slides smoothly along edges.
 */
export function resolveObstacleCollision2D( curX, curZ, nextX, nextZ, obstacles, clearance ) {

	if ( ! obstacles || obstacles.length === 0 || clearance <= 0 ) {

		return { x: nextX, z: nextZ, collided: false };

	}

	let resX = nextX;
	let resZ = nextZ;
	let collided = false;

	// Run two passes to resolve corners where two obstacles meet
	for ( let pass = 0; pass < 2; pass ++ ) {

		let passAdjusted = false;

		for ( let i = 0; i < obstacles.length; i ++ ) {

			const obs = obstacles[ i ];
			const effClearance = getObstacleClearance( obs, clearance );
			const c = closestPointOnObstacle2D( resX, resZ, obs );

			if ( c.inside ) {

				const outX = c.x - resX;
				const outZ = c.z - resZ;
				const outLen = Math.hypot( outX, outZ );

				if ( outLen > 1e-6 ) {

					const nx = outX / outLen;
					const nz = outZ / outLen;
					resX = c.x + nx * effClearance;
					resZ = c.z + nz * effClearance;

				} else {

					resX = curX;
					resZ = curZ;

				}

				collided = true;
				passAdjusted = true;

			} else if ( c.dist < effClearance ) {

				const ox = resX - c.x;
				const oz = resZ - c.z;
				const oLen = Math.hypot( ox, oz );

				if ( oLen > 1e-6 ) {

					const nx = ox / oLen;
					const nz = oz / oLen;
					resX = c.x + nx * effClearance;
					resZ = c.z + nz * effClearance;

				} else {

					const backX = curX - c.x;
					const backZ = curZ - c.z;
					const backLen = Math.hypot( backX, backZ );
					if ( backLen > 1e-6 ) {

						resX = c.x + ( backX / backLen ) * effClearance;
						resZ = c.z + ( backZ / backLen ) * effClearance;

					} else {

						resX = curX;
						resZ = curZ;

					}

				}

				collided = true;
				passAdjusted = true;

			}

		}

		if ( ! passAdjusted ) break;

	}

	return { x: resX, z: resZ, collided };

}

