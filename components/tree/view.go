package tree

import (
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
)

type preparedNode struct {
	Node                                          Node
	Title, Icon, Switcher, Loading, Leaf, Dragger content.Node
}

type view struct {
	Mode                                                                                string
	Consumer                                                                            bool
	ID, ListID, Prefix, Theme, Hash, CSSVar, Base, Class, StateKey, Config, SemanticKey string
	Attrs                                                                               templ.Attributes
	Body, Sources, Icons                                                                templ.Component
}
