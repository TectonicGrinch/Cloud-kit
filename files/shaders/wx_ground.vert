
// Example: ground that takes part in the weather. Its model has to be in scene coordinates already (see wx_object.h)
uniform mat4 g_ViewProjectionMatrix;
attribute vec3 a_Position;
attribute vec3 a_Normal;
varying vec3 v_Normal;
varying vec3 v_Pos;

void main() {
	gl_Position = mul(vec4(a_Position, 1.0), g_ViewProjectionMatrix);
	v_Normal = a_Normal;
	v_Pos = a_Position;
}
