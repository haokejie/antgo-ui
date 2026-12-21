package imagedemo

const ImageExample = `image.PreviewGroup(image.GroupProps{},
    image.New(image.Props{
        Src: "/static/card-cover.svg", Width: 240,
        Alt: option.Some("蓝色山峦插画"),
    }),
    image.New(image.Props{
        Src: "/static/empty-illustration.svg", Width: 120,
        Alt: option.Some("空状态插画"),
    }),
)`
