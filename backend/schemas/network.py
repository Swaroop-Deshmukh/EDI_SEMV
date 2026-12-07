"""Schemas for vendor co-bidding and procurement network graph."""

from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class NetworkNode(BaseModel):
    id: str = Field(..., description="Unique node identifier (vendor UUID or tender ID)")
    label: str = Field(..., description="Display label (vendor name or tender reference)")
    type: str = Field(default="vendor", description="Node category: vendor, buyer, or tender")
    group: Optional[str] = Field(default=None, description="Clustering or community partition group")
    degree: int = Field(default=0, description="Degree centrality (number of connected edges)")
    attributes: Dict[str, Any] = Field(default_factory=dict, description="Metadata attributes")


class NetworkEdge(BaseModel):
    id: str = Field(..., description="Unique edge identifier")
    source: str = Field(..., description="Source node ID")
    target: str = Field(..., description="Target node ID")
    weight: int = Field(default=1, description="Co-bidding occurrence frequency or relationship strength")
    type: str = Field(default="co_bid", description="Relationship type: co_bid, shared_address, or common_director")
    details: Dict[str, Any] = Field(default_factory=dict, description="Edge context details")


class NetworkGraphSummary(BaseModel):
    total_nodes: int = Field(default=0, description="Total nodes in the graph")
    total_edges: int = Field(default=0, description="Total edges in the graph")
    density: float = Field(default=0.0, description="Graph network density")
    connected_components: int = Field(default=0, description="Number of disconnected subgraphs")


class NetworkGraphResponse(BaseModel):
    status: str = Field(default="ready", description="Status code: ready, awaiting_multi_bidder_data, or empty")
    mode: str = Field(default="co_bid", description="Graph type: co_bid (shared tenders) or co_award (shared projects)")
    message: str = Field(default="", description="Human-readable status summary")
    summary: NetworkGraphSummary = Field(default_factory=NetworkGraphSummary)
    nodes: List[NetworkNode] = Field(default_factory=list)
    edges: List[NetworkEdge] = Field(default_factory=list)
