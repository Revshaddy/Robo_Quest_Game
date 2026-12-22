# Runs a player's program. This file is loaded into Pyodide once, before any player code.
import ast, builtins, difflib, importlib, json, sys, traceback, types

FILE = "program.py"
STOP = "\0stop"
MAX_JUMPS = 1_000_000
MAX_PRINT = 200
ALLOWED = {
    "math", "random", "statistics", "collections", "itertools", "functools", "heapq", "bisect", "dataclasses", "enum", "fractions", "decimal",
}
HIDDEN = {"open", "exec", "eval", "compile", "breakpoint", "help", "exit", "quit", "__loader__", "__spec__", "memoryview",
          "getattr", "setattr", "delattr", "vars", "globals", "locals"}
INSIDE = {"gi_frame", "gi_code", "cr_frame", "cr_code", "ag_frame", "ag_code", "tb_frame", "tb_next", "f_back", "f_globals", "f_builtins", "f_locals"}
NUMBERS = {"drive_cm": 1, "turn_deg": 1, "wait": 1, "set_motors": 2}


class Stop(BaseException):
    """The robot was stopped. Not an Exception, so a player's "except" does not catch it by accident."""


class Endless(BaseException):
    pass


def check_names(tree):
    """Python objects can lead to the parts of the program around them. Player code never needs those doors."""
    for node in ast.walk(tree):
        names = []
        if isinstance(node, ast.Attribute):
            names = [node.attr]
        elif isinstance(node, ast.MatchClass):
            names = node.kwd_attrs
        elif isinstance(node, ast.Name) and node.id != "__name__":
            names = [node.id]
        for name in names:
            if name in INSIDE or (name.startswith("__") and name.endswith("__") and name != "__init__"):
                raise ImportError(f"'{name}' is not available here", name=name)


modules = {}


def public(name):
    """A copy of a library that holds only its public functions, not the libraries it uses itself."""
    if name not in modules:
        real = importlib.import_module(name)
        copy = types.ModuleType(name)
        for key in getattr(real, "__all__", dir(real)):
            value = getattr(real, key)
            if not key.startswith("_") and not isinstance(value, types.ModuleType):
                setattr(copy, key, value)
        modules[name] = copy
    return modules[name]


def player_line(frame):
    while frame and frame.f_code.co_filename != FILE:
        frame = frame.f_back
    return frame.f_lineno if frame else None


def make_robot(call, commands):
    class Robot:
        __slots__ = ()

        def __getattr__(self, name):
            raise AttributeError(f"robot has no command called '{name}'", name=name, obj=self)

        def __repr__(self):
            return "<robot>"

    def command(name):
        def run(self, *args):
            count = NUMBERS.get(name, 2 if name == "log" else 0)
            if len(args) != count:
                raise TypeError(f"robot.{name}() needs {count} value{'' if count == 1 else 's'} in the brackets, but got {len(args)}")
            clean = []
            for i, a in enumerate(args):
                if name == "log" and i == 0:
                    clean.append(str(a))
                    continue
                if isinstance(a, bool) or not isinstance(a, (int, float)):
                    raise TypeError(f"robot.{name}() needs a number, but got {type(a).__name__}")
                if a != a or a in (float("inf"), float("-inf")):
                    raise ValueError(f"robot.{name}() needs an ordinary number")
                clean.append(float(a))
            value = call(name, player_line(sys._getframe(1)), json.dumps(clean))
            if value == STOP:
                global jumps
                jumps = MAX_JUMPS  # if the player's code catches this, its next loop ends the program
                raise Stop
            value = json.loads(value)
            if name == "scan":
                return {int(k): v for k, v in value.items()}
            return value

        run.__name__ = name
        return run

    for c in commands:
        setattr(Robot, c, command(c))
    return Robot()


def names_in(error, env, robot):
    if isinstance(error, AttributeError) and error.obj is robot:
        return [n for n in dir(type(robot)) if not n.startswith("_")]
    if isinstance(error, NameError):
        return [n for n in [*env, *dir(builtins)] if not n.startswith("_")]
    return []


def describe(error, env, robot):
    line = None
    if isinstance(error, SyntaxError) and error.filename == FILE:
        line = error.lineno
    for frame, number in traceback.walk_tb(error.__traceback__):
        if frame.f_code.co_filename == FILE:
            line = number
    name = getattr(error, "name", None)
    if isinstance(error, UnboundLocalError):
        name = str(error).split("'")[1]
    close = difflib.get_close_matches(str(name), names_in(error, env, robot), 1, 0.6) if name else []
    text = "".join(traceback.format_exception_only(error)).strip()
    return {
        "type": type(error).__name__,
        "message": str(getattr(error, "msg", None) or error),
        "line": line,
        "suggestion": close[0] if close else None,
        "name": str(name) if name else None,
        "original": (f"Line {line}\n" if line else "") + text,
    }


jumps = 0


def on_jump(code, start, end):
    global jumps
    if code.co_filename != FILE:
        return sys.monitoring.DISABLE
    jumps += 1
    if jumps > MAX_JUMPS:
        raise Endless


sys.monitoring.use_tool_id(3, "robot-quest")
sys.monitoring.register_callback(3, sys.monitoring.events.JUMP, on_jump)
sys.setrecursionlimit(400)


def run_player(source, call, commands):
    """Returns JSON: what was printed, and an error, "stop" or "hang" if the program did not finish."""
    global jumps
    jumps = 0
    printed = []
    robot = make_robot(call, json.loads(commands))

    def say(*values, sep=" ", end="\n", file=None, flush=False):
        if len(printed) < MAX_PRINT:
            printed.extend(str(sep if sep is not None else " ").join(map(str, values))[:400].split("\n"))

    def guarded_import(name, globals=None, locals=None, fromlist=(), level=0):
        if name == "robot":
            return robot
        if name not in ALLOWED:
            raise ImportError(f"'{name}' is not available here", name=name)
        return public(name)

    def no_input(*_):
        raise RuntimeError("input() is not available here")

    safe = {k: v for k, v in vars(builtins).items() if k not in HIDDEN}
    safe.update(print=say, __import__=guarded_import, input=no_input)
    env = {"__builtins__": safe, "__name__": "__main__", "robot": robot}
    result = {}
    try:
        tree = ast.parse(source, FILE)
        check_names(tree)
        code = compile(tree, FILE, "exec")
        sys.monitoring.set_events(3, sys.monitoring.events.JUMP)
        try:
            exec(code, env)
        finally:
            sys.monitoring.set_events(3, 0)
    except Stop:
        result["stop"] = True
    except Endless:
        result["hang"] = True
    except BaseException as error:
        result["error"] = describe(error, env, robot)
    result["printed"] = printed[:MAX_PRINT]
    return json.dumps(result)
