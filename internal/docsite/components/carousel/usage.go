package carouseldemo

const CarouselExample = `carousel.New(carousel.Props{
    Ref: carousel.NewRef("announcements"),
    Arrows: true,
    Slides: []carousel.Slide{
        {Key: key.String("first"), Content: antgo.Text("第一条公告")},
        {Key: key.String("second"), Content: antgo.Text("第二条公告")},
        {Key: key.String("third"), Content: antgo.Text("第三条公告")},
    },
})`
