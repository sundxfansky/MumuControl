namespace MumuControl.Core;

/// <summary>Coordinates are fractions of the displayed image, excluding letterboxing.</summary>
public sealed record RemoteInput
{
    public string Type { get; init; } = "";
    public double? X { get; init; }
    public double? Y { get; init; }
    public double? EndX { get; init; }
    public double? EndY { get; init; }
    public int? DurationMs { get; init; }
    public int? FrameWidth { get; init; }
    public int? FrameHeight { get; init; }
    public string? Key { get; init; }

    public void Validate()
    {
        if (Type == "key")
        {
            if (Key is not ("back" or "home" or "recent")) throw new ArgumentException("不支持的安卓导航按键。");
            if (X is not null || Y is not null || EndX is not null || EndY is not null || DurationMs is not null || FrameWidth is not null || FrameHeight is not null)
                throw new ArgumentException("导航按键不能附带手势参数。");
            return;
        }
        if (Type is not ("tap" or "swipe")) throw new ArgumentException("不支持的画面操控类型。");
        if (Key is not null) throw new ArgumentException("手势不能附带导航按键。");
        ValidateCoordinate(X); ValidateCoordinate(Y);
        if (FrameWidth is null or < 1 or > 8192 || FrameHeight is null or < 1 or > 8192)
            throw new ArgumentException("画面尺寸无效，请刷新画面后重试。");
        if (Type == "swipe")
        {
            ValidateCoordinate(EndX); ValidateCoordinate(EndY);
            if (DurationMs is null or < 100 or > 2000) throw new ArgumentException("滑动或长按时长应为 100～2000 毫秒。");
        }
        else if (EndX is not null || EndY is not null || DurationMs is not null)
            throw new ArgumentException("点击不能附带滑动参数。");
    }

    private static void ValidateCoordinate(double? value)
    {
        if (value is null || !double.IsFinite(value.Value) || value is < 0 or > 1)
            throw new ArgumentException("操控坐标应为画面范围内的 0～1 数值。");
    }
}
